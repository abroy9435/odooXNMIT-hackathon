import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarOff, Check, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { formatDate, initials, todayKey } from '@/lib/utils';
import { useAuth } from '@/features/auth/auth-context';
import type {
  LeaveBalance,
  LeaveRequest,
  LeaveStatus,
  LeaveType,
  Paginated,
} from '@/types/api';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { PageHeader } from '@/components/common/page-header';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/common/states';

const STATUS_VARIANT: Record<LeaveStatus, 'warning' | 'success' | 'destructive' | 'secondary'> = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'destructive',
  CANCELLED: 'secondary',
};

export function TimeOffPage() {
  const { canManage, user } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);

  const { data: balances } = useQuery({
    queryKey: ['leave', 'balances'],
    queryFn: () => api.get<LeaveBalance[]>('/leave/balances'),
  });

  const { data: requests, isPending, error } = useQuery({
    queryKey: ['leave', 'requests'],
    queryFn: () => api.get<Paginated<LeaveRequest>>('/leave/requests', { limit: 100 }),
  });

  return (
    <>
      <PageHeader
        title="Time Off"
        description={
          canManage
            ? 'Your balances, plus every request across the company.'
            : 'Your leave balances and requests.'
        }
        actions={
          <Button onClick={() => setDialogOpen(true)}>
            <Plus />
            New
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {balances?.map((balance) => (
          <Card key={balance.leaveType.id}>
            <CardContent className="p-5">
              <p className="text-sm font-medium">{balance.leaveType.name}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {balance.unlimited ? 'Unlimited' : `${balance.availableDays} Days`}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {balance.unlimited
                  ? `${balance.usedDays} days taken — reduces payable days`
                  : `${balance.usedDays} of ${balance.allocatedDays} used`}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {error ? <ErrorState error={error} /> : null}

      <Card>
        <CardContent className="p-0">
          {isPending ? (
            <div className="p-6">
              <TableSkeleton columns={6} />
            </div>
          ) : requests && requests.data.length === 0 ? (
            <EmptyState
              icon={<CalendarOff className="h-10 w-10" />}
              title="No time off requests"
              description="Requests you submit will appear here with their approval status."
              action={
                <Button onClick={() => setDialogOpen(true)}>
                  <Plus />
                  Request time off
                </Button>
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  {canManage ? <TableHead>Name</TableHead> : null}
                  <TableHead>Start Date</TableHead>
                  <TableHead>End Date</TableHead>
                  <TableHead>Days</TableHead>
                  <TableHead>Time off Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests?.data.map((request) => (
                  <RequestRow
                    key={request.id}
                    request={request}
                    canManage={canManage}
                    isOwn={request.employee.id === user?.employeeId}
                  />
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <NewRequestDialog open={dialogOpen} onOpenChange={setDialogOpen} />
    </>
  );
}

function RequestRow({
  request,
  canManage,
  isOwn,
}: {
  request: LeaveRequest;
  canManage: boolean;
  isOwn: boolean;
}) {
  const queryClient = useQueryClient();
  const [comment, setComment] = useState('');
  const [reviewing, setReviewing] = useState<'approve' | 'reject' | null>(null);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['leave'] });
    // Approval writes LEAVE attendance rows and moves the dashboard status dot.
    void queryClient.invalidateQueries({ queryKey: ['attendance'] });
    void queryClient.invalidateQueries({ queryKey: ['employees'] });
  };

  const reviewMutation = useMutation({
    mutationFn: (action: 'approve' | 'reject') =>
      api.patch(`/leave/requests/${request.id}/${action}`, { comment: comment || undefined }),
    onSuccess: (_data, action) => {
      toast.success(action === 'approve' ? 'Request approved' : 'Request rejected');
      setReviewing(null);
      setComment('');
      invalidate();
    },
    onError: (error) =>
      toast.error(error instanceof ApiError ? error.message : 'Could not review the request'),
  });

  const cancelMutation = useMutation({
    mutationFn: () => api.patch(`/leave/requests/${request.id}/cancel`),
    onSuccess: () => {
      toast.success('Request cancelled');
      invalidate();
    },
    onError: (error) =>
      toast.error(error instanceof ApiError ? error.message : 'Could not cancel'),
  });

  const pending = request.status === 'PENDING';

  return (
    <>
      <TableRow>
        {canManage ? (
          <TableCell>
            <div className="flex items-center gap-3">
              <Avatar className="h-8 w-8">
                {request.employee.avatarUrl ? (
                  <AvatarImage src={request.employee.avatarUrl} alt="" />
                ) : null}
                <AvatarFallback className="text-xs">
                  {initials(request.employee.firstName, request.employee.lastName)}
                </AvatarFallback>
              </Avatar>
              <span className="font-medium">
                {request.employee.firstName} {request.employee.lastName}
              </span>
            </div>
          </TableCell>
        ) : null}

        <TableCell className="whitespace-nowrap">{formatDate(request.startDate)}</TableCell>
        <TableCell className="whitespace-nowrap">{formatDate(request.endDate)}</TableCell>
        <TableCell className="tabular-nums">{request.days}</TableCell>
        <TableCell className="whitespace-nowrap">{request.leaveType.name}</TableCell>
        <TableCell>
          <Badge variant={STATUS_VARIANT[request.status]}>
            {request.status.charAt(0) + request.status.slice(1).toLowerCase()}
          </Badge>
        </TableCell>

        <TableCell className="text-right">
          {canManage && pending ? (
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="success" onClick={() => setReviewing('approve')}>
                <Check />
                Approve
              </Button>
              <Button size="sm" variant="destructive" onClick={() => setReviewing('reject')}>
                <X />
                Reject
              </Button>
            </div>
          ) : isOwn && pending ? (
            <Button
              size="sm"
              variant="ghost"
              loading={cancelMutation.isPending}
              onClick={() => cancelMutation.mutate()}
            >
              Cancel
            </Button>
          ) : request.reviewComment ? (
            <span className="text-xs text-muted-foreground">{request.reviewComment}</span>
          ) : null}
        </TableCell>
      </TableRow>

      <Dialog open={reviewing !== null} onOpenChange={(open) => !open && setReviewing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {reviewing === 'approve' ? 'Approve request' : 'Reject request'}
            </DialogTitle>
            <DialogDescription>
              {request.employee.firstName} {request.employee.lastName} —{' '}
              {request.leaveType.name}, {formatDate(request.startDate)} to{' '}
              {formatDate(request.endDate)} ({request.days} days).
              {reviewing === 'approve'
                ? ' Approving deducts the balance and marks those days as leave.'
                : ''}
            </DialogDescription>
          </DialogHeader>

          {request.reason ? (
            <div className="rounded-md border border-border bg-muted/50 p-3 text-sm">
              <p className="text-xs text-muted-foreground">Reason given</p>
              <p className="mt-1">{request.reason}</p>
            </div>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="comment">Comment (optional)</Label>
            <Textarea
              id="comment"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              rows={3}
            />
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setReviewing(null)}>
              Cancel
            </Button>
            <Button
              variant={reviewing === 'approve' ? 'success' : 'destructive'}
              loading={reviewMutation.isPending}
              onClick={() => reviewing && reviewMutation.mutate(reviewing)}
            >
              {reviewing === 'approve' ? 'Approve' : 'Reject'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function NewRequestDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();

  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [startDate, setStartDate] = useState(todayKey());
  const [endDate, setEndDate] = useState(todayKey());
  const [reason, setReason] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data: leaveTypes } = useQuery({
    queryKey: ['leave', 'types'],
    queryFn: () => api.get<LeaveType[]>('/leave/types'),
    enabled: open,
  });

  const selectedType = leaveTypes?.find((type) => type.id === leaveTypeId);

  // Mirrors the server's working-day count so the "Allocation" field is
  // accurate before submitting. The server recomputes it authoritatively.
  const days = useMemo(() => {
    if (!startDate || !endDate || startDate > endDate) return 0;

    let count = 0;
    const cursor = new Date(`${startDate}T00:00:00`);
    const last = new Date(`${endDate}T00:00:00`);

    while (cursor <= last) {
      const day = cursor.getDay();
      if (day !== 0 && day !== 6) count++;
      cursor.setDate(cursor.getDate() + 1);
    }
    return count;
  }, [startDate, endDate]);

  const mutation = useMutation({
    mutationFn: () =>
      api.post('/leave/requests', {
        leaveTypeId,
        startDate,
        endDate,
        reason: reason || undefined,
        attachmentUrl: attachmentUrl || undefined,
      }),
    onSuccess: () => {
      toast.success('Request submitted');
      void queryClient.invalidateQueries({ queryKey: ['leave'] });
      reset();
      onOpenChange(false);
    },
    onError: (caught) =>
      setError(caught instanceof ApiError ? caught.message : 'Could not submit the request'),
  });

  function reset() {
    setLeaveTypeId('');
    setStartDate(todayKey());
    setEndDate(todayKey());
    setReason('');
    setAttachmentUrl('');
    setError(null);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Time off Type Request</DialogTitle>
          <DialogDescription>
            Weekends are excluded, so only working days count against your balance.
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            setError(null);
            mutation.mutate();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="leaveType">Time off Type</Label>
            <Select value={leaveTypeId} onValueChange={setLeaveTypeId}>
              <SelectTrigger id="leaveType">
                <SelectValue placeholder="Select a type" />
              </SelectTrigger>
              <SelectContent>
                {leaveTypes?.map((type) => (
                  <SelectItem key={type.id} value={type.id}>
                    {type.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="startDate">From</Label>
              <Input
                id="startDate"
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="endDate">To</Label>
              <Input
                id="endDate"
                type="date"
                value={endDate}
                min={startDate}
                onChange={(event) => setEndDate(event.target.value)}
                required
              />
            </div>
          </div>

          <div className="rounded-md border border-border bg-muted/50 px-3 py-2">
            <p className="text-xs text-muted-foreground">Allocation</p>
            <p className="text-sm font-medium tabular-nums">
              {days.toFixed(2)} working day{days === 1 ? '' : 's'}
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="reason">Reason</Label>
            <Textarea
              id="reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={3}
            />
          </div>

          {/* Only offered for types that accept one — sick leave certificates. */}
          {selectedType?.allowsAttachment ? (
            <div className="space-y-2">
              <Label htmlFor="attachment">Attachment</Label>
              <Input
                id="attachment"
                type="url"
                value={attachmentUrl}
                onChange={(event) => setAttachmentUrl(event.target.value)}
                placeholder="https://… link to your certificate"
                aria-describedby="attachment-hint"
              />
              <p id="attachment-hint" className="text-xs text-muted-foreground">
                For a sick leave certificate.
              </p>
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                reset();
                onOpenChange(false);
              }}
            >
              Discard
            </Button>
            <Button type="submit" loading={mutation.isPending} disabled={!leaveTypeId || days === 0}>
              Submit
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
