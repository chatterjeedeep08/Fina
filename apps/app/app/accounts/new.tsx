import { router } from 'expo-router';
import { AccountForm } from '../../src/AccountForm';
import { Page } from '../../src/Page';
import { useCountry } from '../../src/use-ledger';

export default function NewAccount() {
  const country = useCountry();
  if (!country) return null;
  return (
    <Page>
      <AccountForm
        country={country}
        onSaved={({ id }) => {
          router.replace({ pathname: '/accounts/[id]', params: { id } });
        }}
      />
    </Page>
  );
}
