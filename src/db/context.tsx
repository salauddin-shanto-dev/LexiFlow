import React, { createContext, useContext, useMemo } from 'react';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { createExpoDbAdapter, initDatabase, type DbAdapter } from './adapter';

const DbContext = createContext<DbAdapter | null>(null);

function DbAdapterBridge({ children }: { children: React.ReactNode }) {
  const sqliteDb = useSQLiteContext();
  const adapter = useMemo(() => createExpoDbAdapter(sqliteDb), [sqliteDb]);
  return <DbContext.Provider value={adapter}>{children}</DbContext.Provider>;
}

export function DatabaseProvider({ children }: { children: React.ReactNode }) {
  return (
    <SQLiteProvider databaseName="lexiflow.db" onInit={initDatabase}>
      <DbAdapterBridge>{children}</DbAdapterBridge>
    </SQLiteProvider>
  );
}

export function useDb(): DbAdapter {
  const ctx = useContext(DbContext);
  if (!ctx) {
    throw new Error('useDb must be used inside <DatabaseProvider>');
  }
  return ctx;
}
