import React, { createContext, useContext, useMemo } from "react";
import type { ServicesBundle } from "./ports";
import { createHttpServices } from "./http/httpServices";
import { createMockServices } from "./mock/mockServices";
import { LocalStorageTokenStorage } from "./storage/localStorageToken";

export function createDefaultServices(): ServicesBundle {
  const tokenStorage = new LocalStorageTokenStorage();
  if (import.meta.env.VITE_USE_MOCK === "true") {
    return createMockServices(tokenStorage);
  }
  return createHttpServices(tokenStorage);
}

const fallbackServices = createDefaultServices();

const ServiceContext = createContext<ServicesBundle>(fallbackServices);

export const ServiceProvider: React.FC<React.PropsWithChildren<{ services?: ServicesBundle }>> = ({
  services,
  children,
}) => {
  const resolved = useMemo(() => services ?? fallbackServices, [services]);
  return <ServiceContext.Provider value={resolved}>{children}</ServiceContext.Provider>;
};

export function useServices(): ServicesBundle {
  return useContext(ServiceContext);
}
