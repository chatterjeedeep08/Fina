// Generated from in/legal/*.md. Edit those, then run
// `pnpm --filter @fina/jurisdictions generate`.
import type { ConsentPurpose, ConsentText } from '../consent';

export const legal: Record<ConsentPurpose, ConsentText> = {
  terms: {
    version: 'draft-1+1e5adf6e5ac6',
    title: 'Terms of use',
    summary:
      'Fina helps you plan and learn about money. It does not recommend specific investments or insurance, and you stay in charge of every decision.',
    statement: 'I agree to the Terms of use.',
    body: '## What Fina does\n\nFina helps you understand your income, spending, debt and savings, and plan towards goals. It is for personal use by people in India aged 18 or over.\n\n## What Fina does not do\n\n- Fina is not a bank, a broker or a SEBI-registered investment adviser.\n- Fina does not recommend a specific share, fund, scheme provider or insurance policy.\n- Fina does not move your money.\n\n## Your decisions\n\nPlans and explanations in Fina depend on what you enter, and they can be wrong or out of date. Check anything important before you act on it, and speak to a qualified adviser about decisions that need one.\n\n## Your account\n\nAnyone who can open your email can sign in to Fina with a code. Keep your email account secure, and give accurate information about yourself.\n\n## Changes to these terms\n\nIf these terms change, Fina shows you the new version and asks for your agreement again before you continue.',
  },
  privacy: {
    version: 'draft-1+fde0065f2803',
    title: 'Privacy notice',
    summary:
      'Fina stores your email address and the financial details you enter, and uses them to run your account and build your plan. Your data is not sold.',
    statement: 'I have read the Privacy notice and agree to Fina using my data as it describes.',
    body: '## What we collect and why\n\n- Your email address, to create your account and sign you in.\n- If you choose Google sign-in, the email address and account ID Google gives us. We do not ask Google for your name, photo or contacts. Google knows that you signed in to Fina.\n- The type of device or browser you sign in with, to keep your sessions secure.\n- Your choices on this screen, with the date and the version of the text you saw, as a record of your consent.\n- The financial details you enter, such as income, costs, debts, savings and goals, to build and update your plan.\n\n## What we do not do\n\nWe do not sell your data, and we do not use it for advertising.\n\n## Who else handles it\n\nCompanies that host Fina and send its emails process data on our behalf, only to provide the service.\n\nIf you turn on usage analytics, another company, PostHog, stores and counts those events on our behalf. The usage analytics text says what they contain.\n\n## How long we keep it\n\nWe keep your data while you have an account. When your account is deleted we delete your data, except anything the law requires us to keep.\n\n## Your rights\n\nYou can ask to see your data, correct it, or have it deleted. You can withdraw an optional choice at any time under Settings, Privacy. Fina cannot work without the required ones, so to withdraw those, ask us to delete your account.\n\n## Questions and complaints\n\nOur grievance contact is shown under Settings, Privacy. If you are not satisfied with the answer, you can complain to the Data Protection Board of India.',
  },
  ai_processing: {
    version: 'draft-1+9aa4ea7c1010',
    title: 'AI processing',
    summary:
      "Fina's assistant is an AI. To answer you, it reads the financial details you enter and the messages you send it. It can make mistakes.",
    statement: 'I agree to AI processing my financial details and messages to give me guidance.',
    body: '## What the AI reads\n\nWhen you use the assistant, it reads your messages and the parts of your financial profile needed to answer, such as income, debts and goals.\n\n## Why\n\nThe AI explains your finances in plain language and suggests next steps. Calculations are done by ordinary code, and the AI works from the results.\n\n## Who runs it\n\nThe AI models are run by a cloud provider that processes this data on our behalf.\n\n## Its limits\n\nAI answers can be wrong or incomplete. The assistant only suggests: it does not change your plan or your data unless you accept the change.',
  },
  age_18_plus: {
    version: 'draft-1+cde6e9fe7640',
    title: 'Your age',
    summary: 'Fina is only for people aged 18 or over.',
    statement: 'I am 18 or older.',
    body: '',
  },
  analytics: {
    version: 'draft-1+1b3f4033743f',
    title: 'Usage analytics',
    summary:
      'Lets us see which screens and features people use, so we can improve them. Never includes amounts, merchants or anything you type.',
    statement: 'Share usage analytics',
    body: '## What is sent\n\n- That you created your account.\n- Which numbered onboarding steps you finished, without your answers.\n- Your Fina account ID, so the steps of one person can be counted together. Your email address is not sent.\n\nPostHog, the company that receives this for us, also sees your IP address when your device sends it.\n\n## Turning it off\n\nYou can turn this off at any time under Settings, Privacy. Nothing more is sent after that.',
  },
  marketing: {
    version: 'draft-1+a91d1536c63b',
    title: 'News and tips by email',
    summary:
      'Occasional emails about new features and money tips. Sign-in codes are sent either way.',
    statement: 'Send me news and tips',
    body: '',
  },
};
