import { createModel } from '@rematch/core';

import { KEYRING_TYPE } from '@/constant';
import { RootModel } from '.';
import type { Account } from 'background/service/preference';

export type ISimpleAccount = Required<
  Pick<Account, 'address' | 'alianName' | 'index'>
>;

interface IState {
  isExistedKeyring_14332: boolean;
  finalMnemonics: string;
  stashKeyringId_14332: number | null;
  passphrase: string;

  queriedAccountsByAddress: Record<
    Exclude<Account['address'], undefined>,
    Account
  >;

  confirmingAccounts: ISimpleAccount[];
  importedAddresses_14332: Set<Exclude<Account['address'], void>>;
  importedAccounts: Set<Exclude<Pick<Account, 'address' | 'index'>, void>>;
  selectedAddresses: Set<Exclude<Account['address'], void>>;
  draftAddressSelection: Set<Exclude<Account['address'], void>>;
}

const makeInitValues = () => {
  return {
    isExistedKeyring_14332: false,
    finalMnemonics: '',
    passphrase: '',
    stashKeyringId_14332: null,

    queriedAccountsByAddress: {},

    confirmingAccounts: [],
    importedAddresses_14332: new Set(),
    importedAccounts: new Set(),
    selectedAddresses: new Set(),
    draftAddressSelection: new Set(),
  } as IState;
};

export const importMnemonics = createModel<RootModel>()({
  name: 'importMnemonics',

  state: makeInitValues(),

  reducers: {
    setField(state, payload: Partial<typeof state>) {
      return Object.keys(payload).reduce(
        (accu, key) => {
          accu[key] = payload[key];
          return accu;
        },
        { ...state }
      );
    },
  },

  selectors(slice) {
    return {
      accountsToImport() {
        return slice(
          (s) =>
            s.confirmingAccounts.filter(
              (account) => !s.importedAddresses_14332.has(account.address)
            ) as Account[]
        );
      },
      countDraftSelected() {
        return slice(
          (s) =>
            [...s.draftAddressSelection].filter(
              (addr) => !s.importedAddresses_14332.has(addr)
            ).length
        );
      },
    };
  },

  effects: (dispatch) => ({
    switchKeyring(payload: {
      finalMnemonics?: IState['finalMnemonics'];
      passphrase?: IState['passphrase'];
      isExistedKeyring_14332?: IState['isExistedKeyring_14332'];
      stashKeyringId_14332: IState['stashKeyringId_14332'];
    }) {
      const initValues = makeInitValues();

      if (payload.isExistedKeyring_14332 && !payload.finalMnemonics) {
        throw new Error(
          '[imporetMnemonics::switchKeyring] finalMnemonics is required if keyring existed!'
        );
      }

      dispatch.importMnemonics.setField({
        confirmingAccounts: initValues.confirmingAccounts,
        importedAddresses_14332: initValues.importedAddresses_14332,

        draftAddressSelection: initValues.draftAddressSelection,
        queriedAccountsByAddress: initValues.queriedAccountsByAddress,

        finalMnemonics: payload.finalMnemonics || '',
        passphrase: payload.passphrase || '',
        stashKeyringId_14332: payload.stashKeyringId_14332 ?? null,
        isExistedKeyring_14332: payload.isExistedKeyring_14332 ?? false,
      });
    },

    async getImportedAccountsAsync(_?: void, store?) {
      const importedAccounts = !store.importMnemonics.isExistedKeyring_14332
        ? await store.app.wallet.requestKeyring<Account['address'][]>(
            KEYRING_TYPE.HdKeyring,
            'getAccounts',
            store.importMnemonics.stashKeyringId_14332 ?? null
          )
        : await store.app.wallet.requestHDKeyringByMnemonics<
            Account['address'][]
          >(
            store.importMnemonics.finalMnemonics,
            'getAccounts',
            store.importMnemonics.passphrase
          );

      dispatch.importMnemonics.setField({
        importedAddresses_14332: new Set(
          importedAccounts.map((address) => address.toLowerCase())
        ),
      });
    },

    async getImportedAccounts(payload = {}, store) {
      const {
        isExistedKeyring_14332,
        stashKeyringId_14332,
        finalMnemonics,
      } = store.importMnemonics;
      const wallet = store.app.wallet;
      let addresses: string[];

      if (!isExistedKeyring_14332) {
        addresses = await wallet.requestKeyring(
          KEYRING_TYPE.HdKeyring,
          'getAccounts',
          stashKeyringId_14332 ?? null
        );
      } else {
        addresses = await wallet.requestHDKeyringByMnemonics(
          finalMnemonics,
          'getAccounts',
          store.importMnemonics.passphrase
        );
      }

      const accounts = await Promise.all(
        addresses.map(async (address) => {
          let index = 0;

          if (!isExistedKeyring_14332) {
            index = (
              await wallet.requestKeyring(
                KEYRING_TYPE.HdKeyring,
                'getInfoByAddress',
                stashKeyringId_14332 ?? null,
                address
              )
            ).index;
          } else {
            index = (
              await wallet.requestHDKeyringByMnemonics(
                finalMnemonics,
                'getInfoByAddress',
                store.importMnemonics.passphrase,
                address
              )
            ).index;
          }
          return {
            address,
            index: index + 1,
          };
        })
      );

      return accounts;
    },

    async cleanUpImportedInfoAsync(_?: void, store?) {
      if (!store.importMnemonics.isExistedKeyring_14332) {
        store.app.wallet.requestKeyring(
          KEYRING_TYPE.HdKeyring,
          'cleanUp',
          store.importMnemonics.stashKeyringId_14332 ?? null
        );
      } else {
        store.app.wallet.requestHDKeyringByMnemonics(
          store.importMnemonics.finalMnemonics,
          'cleanUp',
          store.importMnemonics.passphrase
        );
      }
    },

    async getAccounts(
      payload: { firstFlag?: boolean; start?: number; end?: number },
      store
    ) {
      const { firstFlag = false, start, end } = payload;

      const wallet = store.app.wallet;
      let accounts: Account[];
      if (!store.importMnemonics.isExistedKeyring_14332) {
        const stashKeyringId_14332 = store.importMnemonics.stashKeyringId_14332;

        accounts = firstFlag
          ? await wallet.requestKeyring(
              KEYRING_TYPE.HdKeyring,
              'getFirstPage',
              stashKeyringId_14332 ?? null
            )
          : end
          ? await wallet.requestKeyring(
              KEYRING_TYPE.HdKeyring,
              'getAddresses',
              stashKeyringId_14332 ?? null,
              start,
              end
            )
          : await wallet.requestKeyring(
              KEYRING_TYPE.HdKeyring,
              'getNextPage',
              stashKeyringId_14332 ?? null
            );
      } else {
        const finalMnemonics = store.importMnemonics.finalMnemonics;
        const passphrase = store.importMnemonics.passphrase;
        accounts = firstFlag
          ? await wallet.requestHDKeyringByMnemonics(
              finalMnemonics,
              'getFirstPage',
              passphrase
            )
          : end
          ? await wallet.requestHDKeyringByMnemonics(
              finalMnemonics,
              'getAddresses',
              passphrase,
              start,
              end
            )
          : await wallet.requestHDKeyringByMnemonics(
              finalMnemonics,
              'getNextPage',
              passphrase
            );
      }

      dispatch.importMnemonics.memorizeQuriedAccounts({
        accounts,
      });
      return accounts;
    },

    memorizeQuriedAccounts(payload: { accounts: Account[] }, store) {
      const queriedAccountsByAddress =
        store.importMnemonics.queriedAccountsByAddress;

      payload.accounts.forEach((account) => {
        queriedAccountsByAddress[account.address] = account;
      });

      dispatch.importMnemonics.setField({
        queriedAccountsByAddress: Object.assign({}, queriedAccountsByAddress),
      });
    },

    async setImportingAccountAlianNameByIndex(
      payload: { index: Account['index']; alianName: string },
      store
    ) {
      const confirmingAccounts = store.importMnemonics.confirmingAccounts;
      const accountIndex = confirmingAccounts.findIndex(
        (item) => item.index === payload.index
      );
      const account = confirmingAccounts[accountIndex];

      if (account) {
        account.alianName = payload.alianName;
        dispatch.importMnemonics.setField({
          confirmingAccounts: [...confirmingAccounts],
        });
      }
    },

    async setSelectedAccounts(
      addresses: Exclude<Account['address'], void>[],
      store
    ) {
      const importedAddresses_14332 = store.importMnemonics.importedAddresses_14332;
      const stashKeyringId_14332 = store.importMnemonics.stashKeyringId_14332!;
      const isExistedKeyring_14332 = store.importMnemonics.isExistedKeyring_14332;
      const queriedAccountsByAddress =
        store.importMnemonics.queriedAccountsByAddress;

      const selectedAddresses = new Set(addresses);
      const addressList = [...selectedAddresses].sort(
        (a, b) =>
          queriedAccountsByAddress[a].index! -
          queriedAccountsByAddress[b].index!
      );

      if (isExistedKeyring_14332) {
        const addressesUnImporeted = addressList.filter(
          (addr) => !importedAddresses_14332.has(addr)
        );
        await store.app.wallet.generateAliasCacheForExistedMnemonic(
          store.importMnemonics.finalMnemonics,
          addressesUnImporeted
        );
      } else {
        await store.app.wallet.generateAliasCacheForFreshMnemonic(
          stashKeyringId_14332,
          addressList.map((addr) => queriedAccountsByAddress[addr].index! - 1)
        );
      }

      const confirmingAccounts = await Promise.all(
        addressList.map(async (addr) => {
          const account = queriedAccountsByAddress[addr];
          let alianName = (await store.app.wallet.getAlianName(addr))!;
          if (!alianName) {
            const draftContactItem = await store.app.wallet.getCacheAlias(
              account.address
            );
            alianName = draftContactItem!.name;
          }

          return {
            address: account.address,
            index: account.index!,
            alianName: alianName,
          };
        })
      );

      dispatch.importMnemonics.setField({
        confirmingAccounts,
        selectedAddresses,
      });
    },

    beforeImportMoreAddresses(_?: void, store?) {
      const selectedAddresses = store.importMnemonics.selectedAddresses;
      dispatch.importMnemonics.setField({
        draftAddressSelection: new Set([...selectedAddresses]),
      });
    },

    clearDraftAddresses() {
      dispatch.importMnemonics.setField({
        draftAddressSelection: new Set(),
      });
    },

    async confirmAllImportingAccountsAsync(_?: void, store?) {
      const stashKeyringId_14332 = store.importMnemonics.stashKeyringId_14332;
      const confirmingAccounts = store.importMnemonics.confirmingAccounts;
      const importedAddresses_14332 = store.importMnemonics.importedAddresses_14332;
      const accountsToImport: ISimpleAccount[] = confirmingAccounts.filter(
        (account) => !importedAddresses_14332.has(account.address)
      );

      if (!store.importMnemonics.isExistedKeyring_14332) {
        await store.app.wallet.requestKeyring(
          KEYRING_TYPE.HdKeyring,
          'activeAccounts',
          stashKeyringId_14332 ?? null,
          accountsToImport.map((acc) => (acc.index as number) - 1)
        );
        await store.app.wallet.addKeyring(stashKeyringId_14332!);
      } else {
        await store.app.wallet.activeAndPersistAccountsByMnemonics(
          store.importMnemonics.finalMnemonics,
          store.importMnemonics.passphrase,
          accountsToImport
        );
      }

      await Promise.all(
        accountsToImport.map((account) => {
          return store.app.wallet.updateAlianName(
            account.address?.toLowerCase(),
            account.alianName || ''
          );
        })
      );
    },
  }),
});
