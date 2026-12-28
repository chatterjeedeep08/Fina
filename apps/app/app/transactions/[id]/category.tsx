import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CategoryChips } from '../../../src/CategoryChips';
import { Checkbox } from '../../../src/controls';
import { showDay } from '../../../src/day';
import { alikeText, amountText, ledgerErrorText } from '../../../src/ledger';
import { Loading, Page, Problem } from '../../../src/Page';
import { fontSize, space, useTheme } from '../../../src/theme';
import { useAlike, useChooseCategory, useCountry, useTransaction } from '../../../src/use-ledger';

export default function ChooseCategory() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const country = useCountry();
  const transaction = useTransaction(id);
  const alike = useAlike(id);
  const choose = useChooseCategory(id);
  const [remember, setRemember] = useState(true);
  if (!transaction.data || !alike.data || !country) {
    return (
      <Loading
        failed={transaction.isError || alike.isError}
        onRetry={() => {
          void transaction.refetch();
          void alike.refetch();
        }}
      />
    );
  }

  const { description, amount, bookedOn, category } = transaction.data;
  const shown = amountText(amount, country.locale);
  const rememberLabel = alikeText(alike.data);
  return (
    <Page>
      <View style={styles.what}>
        <Text role="heading" style={[styles.title, { color: colors.text }]}>
          What was this for?
        </Text>
        <Text style={[styles.text, { color: colors.text }]}>{description}</Text>
        <Text style={[styles.small, { color: colors.textMuted }]}>
          {shown} · {showDay(bookedOn, country.locale)}
        </Text>
      </View>
      <View>
        {rememberLabel !== null && (
          <Checkbox label={rememberLabel} checked={remember} onChange={setRemember} />
        )}
        <Problem text={choose.error ? ledgerErrorText(choose.error) : ''} />
        <CategoryChips
          value={category}
          incomeLast={!shown.startsWith('+')}
          disabled={choose.isPending}
          onChange={(chosen) => {
            choose.mutate(
              { category: chosen, remember: remember && rememberLabel !== null },
              {
                onSuccess: () => {
                  router.back();
                },
              },
            );
          }}
        />
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  what: { gap: space.xs },
  title: { fontSize: fontSize.lg, fontWeight: '700' },
  text: { fontSize: fontSize.md, lineHeight: 24 },
  small: { fontSize: fontSize.sm },
});
