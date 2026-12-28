import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Loading, Page } from '../../src/Page';
import { TransactionForm } from '../../src/TransactionForm';
import { useAccounts, useCountry } from '../../src/use-ledger';

export default function NewTransaction() {
  const { accountId } = useLocalSearchParams<{ accountId?: string }>();
  const country = useCountry();
  const { data, isError, refetch } = useAccounts();
  if (!data || !country) return <Loading failed={isError} onRetry={() => void refetch()} />;
  if (data.accounts.length === 0) return <Redirect href="/accounts/new" />;
  return (
    <Page>
      <TransactionForm
        accounts={data.accounts}
        accountId={accountId}
        country={country}
        onSaved={() => {
          router.back();
        }}
      />
    </Page>
  );
}
