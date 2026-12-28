import type { ConsentItem } from '@fina/api-client';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { legalBlocks } from './consent';
import { fontSize, space, useTheme } from './theme';

/** Title, plain-language summary, and the full text behind a link. */
export function ConsentText({ item }: { item: ConsentItem }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Text role="heading" aria-level={2} style={[styles.title, { color: colors.text }]}>
        {item.title}
      </Text>
      <Text style={[styles.text, { color: colors.textMuted }]}>{item.summary}</Text>
      {item.body !== '' && (
        <Pressable
          role="button"
          aria-expanded={open}
          aria-label={`${open ? 'Hide' : 'Read'} the full text: ${item.title}`}
          onPress={() => {
            setOpen(!open);
          }}
          style={styles.link}
        >
          <Text style={[styles.linkText, { color: colors.tint }]}>
            {open ? 'Hide the full text' : 'Read the full text'}
          </Text>
        </Pressable>
      )}
      {open && (
        <View style={[styles.body, { backgroundColor: colors.surface }]}>
          {legalBlocks(item.body).map(({ kind, text }, i) =>
            kind === 'heading' ? (
              <Text
                key={i}
                role="heading"
                aria-level={3}
                style={[styles.heading, { color: colors.text }]}
              >
                {text}
              </Text>
            ) : (
              <Text key={i} style={[styles.text, { color: colors.text }]}>
                {kind === 'bullet' ? `•  ${text}` : text}
              </Text>
            ),
          )}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: fontSize.md, fontWeight: '700', marginBottom: space.xs },
  text: { fontSize: fontSize.md, lineHeight: 22 },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { fontSize: fontSize.md, fontWeight: '600' },
  body: { borderRadius: 10, padding: space.md, gap: space.sm },
  heading: { fontSize: fontSize.md, fontWeight: '700', marginTop: space.xs },
});
