import { MAX_FILE_BYTES } from '@fina/contracts';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

export interface PickedFile {
  name: string;
  base64: string;
}

/** By ending for browsers, by type for phones. Banks and phones label CSV files in many ways. */
const TYPES =
  Platform.OS === 'web'
    ? ['.csv', '.txt', '.tsv', '.xlsx', '.xls', '.pdf']
    : [
        'application/pdf',
        'text/*',
        'application/csv',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      ];

/** Asks for a statement. Null when the person closes the picker. */
export async function pickFile(): Promise<PickedFile | 'tooBig' | null> {
  const { assets } = await DocumentPicker.getDocumentAsync({ type: TYPES, base64: true });
  const asset = assets?.[0];
  if (!asset) return null;
  if (asset.size !== undefined && asset.size > MAX_FILE_BYTES) return 'tooBig';
  if (Platform.OS === 'web') {
    // A data: address, with the content after the comma.
    return { name: asset.name, base64: asset.base64?.split(',')[1] ?? '' };
  }
  const file = new File(asset.uri);
  try {
    return { name: asset.name, base64: await file.base64() };
  } finally {
    // The picker leaves a copy in the app's cache.
    file.delete();
  }
}
