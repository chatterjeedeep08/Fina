import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { DeleteButton } from '../../src/controls';
import { ledgerErrorText } from '../../src/ledger';
import { Loading, Page, Problem } from '../../src/Page';
import { TransactionForm } from '../../src/TransactionForm';
import {
  useAccounts,
  useCountry,
  useDeleteTransaction,
  useTransaction,
} from '../../src/use-ledger';

export default function EditTransaction() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const country = useCountry();
  const accounts = useAccounts();
  const transaction = useTransaction(id);
  const remove = useDeleteTransaction();
  if (!accounts.data || !transaction.data || !country) {
    return (
      <Loading
        failed={accounts.isError || transaction.isError}
        onRetry={() => {
          void accounts.refetch();
          void transaction.refetch();
        }}
      />
    );
  }

  const back = () => {
    router.back();
  };
  return (
    <Page>
      <TransactionForm
        transaction={transaction.data}
        accounts={accounts.data.accounts}
        country={country}
        onSaved={back}
        footer={(saving) => (
          <View>
            <DeleteButton
              label="Delete transaction"
              question="Delete this transaction? This cannot be undone."
              busy={remove.isPending}
              disabled={saving}
              onDelete={() => {
                remove.mutate(id, { onSuccess: back });
              }}
            />
            <Problem text={remove.error ? ledgerErrorText(remove.error) : ''} />
          </View>
        )}
      />
    </Page>
  );
}
