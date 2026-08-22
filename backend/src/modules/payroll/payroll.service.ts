import { ComponentType, ComputationType } from '@prisma/client';
import { businessRule } from '../../utils/errors';
import {
  Decimal,
  type DecimalInput,
  money,
  percentOf,
  round2,
  sum,
  toDecimal,
} from '../../utils/money';

/**
 * Salary computation. See docs/03-business-rules.md section 2.
 *
 * The Admin enters exactly one figure — the monthly wage — and every component
 * and deduction derives from it.
 */

interface ComponentRule {
  type: ComponentType;
  label: string;
  description: string;
  computationType: ComputationType;
  /** Percentage, or a rupee amount when the computation type is FIXED. */
  value: Decimal;
}

/**
 * The five derived components, in computation order. Basic must come first
 * because the four below it are percentages *of Basic*.
 *
 * Fixed Allowance is not listed here — it is the remainder, computed last, and
 * is what guarantees the components total exactly the wage.
 */
const COMPONENT_RULES: ComponentRule[] = [
  {
    type: ComponentType.BASIC,
    label: 'Basic Salary',
    description: 'Defined from company cost and computed on monthly wages',
    computationType: ComputationType.PERCENT_OF_WAGE,
    value: toDecimal(50),
  },
  {
    type: ComponentType.HRA,
    label: 'House Rent Allowance',
    description: 'HRA provided to employees, 50% of the basic salary',
    computationType: ComputationType.PERCENT_OF_BASIC,
    value: toDecimal(50),
  },
  {
    type: ComponentType.STANDARD_ALLOWANCE,
    label: 'Standard Allowance',
    description:
      'A predetermined, fixed amount provided to the employee as part of their salary',
    computationType: ComputationType.FIXED,
    value: toDecimal(4167),
  },
  {
    type: ComponentType.PERFORMANCE_BONUS,
    label: 'Performance Bonus',
    description:
      'Variable amount paid during payroll, calculated as a percentage of the basic salary',
    computationType: ComputationType.PERCENT_OF_BASIC,
    value: toDecimal(8.33),
  },
  {
    type: ComponentType.LTA,
    label: 'Leave Travel Allowance',
    description:
      'Paid by the company to cover travel expenses, calculated as a percentage of the basic salary',
    computationType: ComputationType.PERCENT_OF_BASIC,
    value: toDecimal(8.33),
  },
];

const FIXED_ALLOWANCE_META = {
  type: ComponentType.FIXED_ALLOWANCE,
  label: 'Fixed Allowance',
  description:
    'The remaining portion of wages, determined after calculating all other salary components',
};

export interface ComputedComponent {
  type: ComponentType;
  label: string;
  description: string;
  computationType: ComputationType;
  /** The configured percentage or fixed rupee input, as a string. */
  value: string;
  /** The computed monthly rupee amount, as a string. */
  amount: string;
  /** Share of Basic, for display — the wireframe shows this column. */
  percentOfBasic: string;
}

export interface SalaryBreakdown {
  monthlyWage: string;
  yearlyWage: string;
  components: ComputedComponent[];
  deductions: {
    employeePf: string;
    employerPf: string;
    professionalTax: string;
    pfRatePercent: string;
  };
  gross: string;
  /** Take-home: gross less employee PF and professional tax. */
  net: string;
}

export interface SalaryInput {
  monthlyWage: DecimalInput;
  pfRatePercent?: DecimalInput;
  professionalTax?: DecimalInput;
}

/**
 * The lowest wage the component structure can represent.
 *
 * Standard Allowance is a flat 4167 while everything else scales with the
 * wage, so below this point the five derived components already exceed the
 * wage and Fixed Allowance would have to be negative.
 */
export function minimumSupportedWage(): Decimal {
  // Express each rule as "coefficient * wage + flat", then solve for the wage
  // at which the coefficients and flats exactly consume it. Derived from
  // COMPONENT_RULES rather than restated, so changing a rate updates this too.
  const basicShare = COMPONENT_RULES[0]!.value.div(100);

  let scalingShare = toDecimal(0);
  let flatTotal = toDecimal(0);

  for (const rule of COMPONENT_RULES) {
    switch (rule.computationType) {
      case ComputationType.PERCENT_OF_WAGE:
        scalingShare = scalingShare.plus(rule.value.div(100));
        break;
      case ComputationType.PERCENT_OF_BASIC:
        scalingShare = scalingShare.plus(rule.value.div(100).mul(basicShare));
        break;
      case ComputationType.FIXED:
        flatTotal = flatTotal.plus(rule.value);
        break;
    }
  }

  const headroom = toDecimal(1).minus(scalingShare);

  // No positive wage works if the percentages alone already consume 100%.
  if (headroom.lessThanOrEqualTo(0)) {
    throw businessRule(
      'Salary component percentages total 100% or more, leaving no room for fixed components',
    );
  }

  return round2(flatTotal.div(headroom));
}

/**
 * Computes the full breakdown without touching the database. Used both by the
 * live preview endpoint and by the persistence path, so the figures an Admin
 * sees while typing are produced by the exact same code that gets saved.
 */
export function computeSalaryBreakdown(input: SalaryInput): SalaryBreakdown {
  const wage = toDecimal(input.monthlyWage);

  if (wage.lessThanOrEqualTo(0)) {
    throw businessRule('Monthly wage must be greater than zero');
  }

  const pfRate = toDecimal(input.pfRatePercent ?? 12);
  const professionalTax = toDecimal(input.professionalTax ?? 200);

  // Basic first — four of the five rules below depend on it.
  const basic = percentOf(wage, COMPONENT_RULES[0]!.value);

  const derived = COMPONENT_RULES.map((rule) => {
    const amount =
      rule.computationType === ComputationType.PERCENT_OF_WAGE
        ? percentOf(wage, rule.value)
        : rule.computationType === ComputationType.PERCENT_OF_BASIC
          ? percentOf(basic, rule.value)
          : rule.value;

    return { rule, amount };
  });

  // Subtotal is kept unrounded; only the final amounts are rounded, so
  // accumulated rounding error cannot make the components miss the wage.
  const subtotal = sum(derived.map((d) => d.amount));
  const fixedAllowance = wage.minus(subtotal);

  if (fixedAllowance.lessThan(0)) {
    throw businessRule(
      `A monthly wage of ${money(wage)} is too low for this salary structure. ` +
        `The Standard Allowance is a flat ${money(4167)}, so the minimum ` +
        `supported wage is ${money(minimumSupportedWage())}.`,
    );
  }

  const components: ComputedComponent[] = [
    ...derived.map(({ rule, amount }) => ({
      type: rule.type,
      label: rule.label,
      description: rule.description,
      computationType: rule.computationType,
      value: money(rule.value),
      amount: money(amount),
      percentOfBasic: shareOfBasic(amount, basic),
    })),
    {
      ...FIXED_ALLOWANCE_META,
      computationType: ComputationType.FIXED,
      value: money(fixedAllowance),
      amount: money(fixedAllowance),
      percentOfBasic: shareOfBasic(fixedAllowance, basic),
    },
  ];

  const pfAmount = round2(percentOf(basic, pfRate));

  return {
    monthlyWage: money(wage),
    yearlyWage: money(wage.mul(12)),
    components,
    deductions: {
      employeePf: money(pfAmount),
      // A company cost, not withheld from the employee — it does not reduce net.
      employerPf: money(pfAmount),
      professionalTax: money(professionalTax),
      pfRatePercent: money(pfRate),
    },
    gross: money(wage),
    net: money(wage.minus(pfAmount).minus(professionalTax)),
  };
}

function shareOfBasic(amount: DecimalInput, basic: Decimal): string {
  if (basic.lessThanOrEqualTo(0)) return '0.00';
  return toDecimal(amount)
    .div(basic)
    .mul(100)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
    .toFixed(2);
}

/** Maps a computed breakdown onto rows ready for `salaryComponent.createMany`. */
export function toComponentRows(breakdown: SalaryBreakdown, salaryStructureId: string) {
  return breakdown.components.map((component) => ({
    salaryStructureId,
    type: component.type,
    computationType: component.computationType,
    value: toDecimal(component.value),
    amount: toDecimal(component.amount),
  }));
}
