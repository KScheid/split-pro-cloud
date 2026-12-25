import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Input, Text, toast } from '@/components/ui';
import { API_URL, DEFAULT_API_URL, normalizeServerUrl, saveServerUrl } from '@/lib/config';
import { spacing } from '@/theme/tokens';

/**
 * TheBox fork: shows which server the app talks to and lets you change it (sign-in screen).
 * The new address is used after the app restarts.
 */
export const ServerAddress: React.FC<{ disabled?: boolean }> = ({ disabled }) => {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(API_URL);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const onSave = async () => {
    const url = normalizeServerUrl(value);
    if (!url) {
      setError(t('server.invalid'));
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(`${url}/api/auth/providers`);
      if (!response.ok) {
        throw new Error(String(response.status));
      }
    } catch {
      setSaving(false);
      setError(t('server.unreachable'));
      return;
    }
    await saveServerUrl(url === DEFAULT_API_URL ? null : url);
    setSaving(false);
    setEditing(false);
    toast.success(url === API_URL ? t('server.unchanged') : t('server.saved_restart'));
  };

  if (!editing) {
    return (
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={() => setEditing(true)}
        style={styles.summary}
      >
        <Text variant="footnote" color="secondaryLabel" align="center">
          {t('server.label')}: {API_URL}
        </Text>
        <Text variant="footnote" color="tint" align="center">
          {t('server.change')}
        </Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.editor}>
      <Input
        value={value}
        onChangeText={(next) => {
          setValue(next);
          setError(null);
        }}
        placeholder="http://192.168.1.10:3000"
        keyboardType="url"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="done"
        editable={!saving}
        onSubmitEditing={() => void onSave()}
        error={error}
        accessibilityLabel={t('server.label')}
      />
      <Button
        fullWidth
        title={t('server.save')}
        loading={saving}
        disabled={saving}
        onPress={() => void onSave()}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  summary: { gap: spacing[1], paddingVertical: spacing[2] },
  editor: { gap: spacing[3] },
});
