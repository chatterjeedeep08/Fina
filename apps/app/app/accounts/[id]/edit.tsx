import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { AccountForm } from '../../../src/AccountForm';
import { DeleteButton } from '../../../src/controls';
import { ledgerErrorText } from '../../../src/ledger';
import { Loading, Page, Problem } from '../../../src/Page';
import { useAccounts, useCountry, useDeleteAccount } from '../../../src/use-ledger';

export default function EditAccount() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const country = useCountry();
  const { data, isError, refetch } = useAccounts();
  const remove = useDeleteAccount();
  if (!data || !country) return <Loading failed={isError} onRetry={() => void refetch()} />;
  const account = data.accounts.find((a) => a.id === id);
  if (!account) return <Redirect href="/money" />;

  return (
    <Page>
      <AccountForm
        account={account}
        country={country}
        onSaved={() => {
          router.dismissTo({ pathname: '/accounts/[id]', params: { id } });
        }}
        footer={(saving) => (
          <View>
            <DeleteButton
              label="Delete account"
              question={`Delete ${account.name} and every transaction in it? This cannot be undone.`}
              busy={remove.isPending}
              disabled={saving}
              onDelete={() => {
                remove.mutate(id, {
                  onSuccess: () => {
                    router.dismissTo('/money');
                  },
                });
              }}
            />
            <Problem text={remove.error ? ledgerErrorText(remove.error) : ''} />
          </View>
        )}
      />
    </Page>
  );
}
