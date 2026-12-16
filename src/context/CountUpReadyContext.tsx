import React, { createContext, useContext } from 'react';

const CountUpReadyContext = createContext<boolean>(true);

export const CountUpReadyProvider: React.FC<{
  canAnimate: boolean;
  children: React.ReactNode;
}> = ({ canAnimate, children }) => (
  <CountUpReadyContext.Provider value={canAnimate}>
    {children}
  </CountUpReadyContext.Provider>
);

export function useCountUpReady(): boolean {
  return useContext(CountUpReadyContext);
}
