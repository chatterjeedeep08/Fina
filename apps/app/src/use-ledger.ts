import {
  addAccount,
  addTransaction,
  changeAccount,
  changeTransaction,
  chooseCategory,
  countUnsorted,
  deleteAccount,
  deleteTransaction,
  getAccounts,
  getAlike,
  getImports,
  getTransaction,
  getTransactions,
  importStatement,
  readStatementLayout,
  reviewStatement,
  undoImport,
  type CategoryChoice,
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

/** How many others a remembered category would change. Counted afresh each time it is asked. */
export function useAlike(id: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: ['alike', userId, id],
    queryFn: () => getAlike(api, id),
    enabled: userId !== undefined,
    gcTime: 0,
  });
}

/** How many transactions have no category. */
export function useUnsorted() {
  const userId = useUserId();
  return useQuery({
    queryKey: ['unsorted', userId],
    queryFn: () => countUnsorted(api),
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
        queryClient.invalidateQueries({ queryKey: ['unsorted', userId] }),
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

/** Picks a transaction's category, and maybe the same for others like it. */
export function useChooseCategory(id: string) {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useLedgerChange(async (body: CategoryChoice) => {
    const changed = await chooseCategory(api, id, body);
    // The page underneath shows it, and is not fetched again while open.
    queryClient.setQueryData(['transaction', userId, id], changed);
    return changed;
  });
}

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
