import Constants from 'expo-constants';

interface Extra {
  appEnv: 'local' | 'staging';
  apiUrl: string;
}

const extra = Constants.expoConfig?.extra as Partial<Extra> | undefined;

export const appEnv = extra?.appEnv ?? 'local';
export const apiUrl = extra?.apiUrl ?? 'http://localhost:3000';
