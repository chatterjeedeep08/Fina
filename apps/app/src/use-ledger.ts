import {
  addAccount,
  addTransaction,
  changeAccount,
  changeTransaction,
  deleteAccount,
  deleteTransaction,
  getAccounts,
  getImports,
  getTransaction,
  getTransactions,
  importStatement,
  readStatementLayout,
  reviewStatement,
  undoImport,
  type NewAccount,
  type NewImport,
  type NewTransaction,
  type StatementCheck,
  type StatementFile,
  type TransactionQuery,
} from '@fina/api-client';
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { api } from './api';
import { authClient } from './auth';
import { useProfile } from './use-profile';

const useUserId = () => authClient.useSession().data?.user.id;

/** The currency and locale amounts are entered and shown in. */
export function useCountry() {
  return useProfile().data?.answers.country ?? undefined;
}

export function useAccounts() {
  const userId = useUserId();
  return useQuery({
    queryKey: ['accounts', userId],
    queryFn: () => getAccounts(api),
    enabled: userId !== undefined,
  });
}

/** Transactions newest first, a page at a time. */
export function useTransactions(query: Omit<TransactionQuery, 'cursor'>) {
  const userId = useUserId();
  return useInfiniteQuery({
    queryKey: ['transactions', userId, query],
    queryFn: ({ pageParam }) =>
      getTransactions(api, { ...query, ...(pageParam !== null && { cursor: pageParam }) }),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    enabled: userId !== undefined,
    // The old list stays up while a search narrows it.
    placeholderData: keepPreviousData,
  });
}

export function useTransaction(id: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: ['transaction', userId, id],
    queryFn: () => getTransaction(api, id),
    enabled: userId !== undefined,
  });
}

/** A change to an account or transaction. Any of them can move balances and lists. */
function useLedgerChange<T, R>(mutationFn: (input: T) => Promise<R>) {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn,
    onSuccess: async () => {
      // Not refetched while on screen: it may be the one just deleted.
      void queryClient.invalidateQueries({
        queryKey: ['transaction', userId],
        refetchType: 'none',
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['accounts', userId] }),
        queryClient.invalidateQueries({ queryKey: ['transactions', userId] }),
        queryClient.invalidateQueries({ queryKey: ['imports', userId] }),
      ]);
    },
    // Agreement may have lapsed because a text changed.
    onError: () => queryClient.invalidateQueries({ queryKey: ['consents', userId] }),
  });
}

/** Adds an account, or changes the one with this id. */
export const useSaveAccount = (id?: string) =>
  useLedgerChange(({ type, ...rest }: NewAccount) =>
    id === undefined ? addAccount(api, { type, ...rest }) : changeAccount(api, id, rest),
  );
export const useDeleteAccount = () => useLedgerChange((id: string) => deleteAccount(api, id));

/** Adds a transaction, or changes the one with this id. */
export const useSaveTransaction = (id?: string) =>
  useLedgerChange((body: NewTransaction) =>
    id === undefined ? addTransaction(api, body) : changeTransaction(api, id, body),
  );
export const useDeleteTransaction = () =>
  useLedgerChange((id: string) => deleteTransaction(api, id));

/** Statements imported into an account, newest first. */
export function useImports(accountId: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: ['imports', userId, accountId],
    queryFn: () => getImports(api, accountId),
    enabled: userId !== undefined,
  });
}

// These two change nothing, but answer a file rather than an address.
export const useReadLayout = () =>
  useMutation({ mutationFn: (body: StatementFile) => readStatementLayout(api, body) });
export const useReviewStatement = () =>
  useMutation({ mutationFn: (body: StatementCheck) => reviewStatement(api, body) });

export const useImportStatement = () =>
  useLedgerChange((body: NewImport) => importStatement(api, body));
export const useUndoImport = () => useLedgerChange((id: string) => undoImport(api, id));
