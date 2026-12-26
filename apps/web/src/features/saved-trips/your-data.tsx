import { ConfirmButton } from '../../components/confirm-button';
import { ErrorNotice } from '../../components/error-notice';
import { forgetActiveTrip } from '../navigation/active-trip';
import { forgetTraveller } from '../traveller/use-traveller';
import { useDeleteAllData } from './use-saved-trips';

export function YourData({ hasSession }: { hasSession: boolean }) {
  // Loading the page again clears the trip on screen and starts a new session.
  const removeAll = useDeleteAllData(() => {
    forgetTraveller();
    forgetActiveTrip();
    window.location.reload();
  });
  return (
    <section aria-labelledby="your-data" className="space-y-3">
      <h3 id="your-data" className="font-bold">
        Your data
      </h3>
      <p className="text-ink-soft text-sm">
        Everything here belongs to this browser. If you clear its cookies, you can no longer open
        it. Trips are deleted after 90 days.
      </p>
      {removeAll.error && <ErrorNotice error={removeAll.error} />}
      <ConfirmButton
        label="Delete all my data"
        confirmLabel="Delete everything"
        disabled={!hasSession || removeAll.isPending}
        onConfirm={() => {
          removeAll.mutate();
        }}
      />
    </section>
  );
}
