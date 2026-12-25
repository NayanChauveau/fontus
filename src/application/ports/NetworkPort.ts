import type { ListDistributionNetworksResultDto } from "../dtos/DistributionNetworkDto";

export type NetworkLookupOptions = {
  refresh?: boolean;
  /** The caller's quota, awaited only when the lookup goes to Hub’Eau. */
  beforeRemoteFetch?: () => Promise<void>;
};

export type NetworkPort = {
  listByCitycode(
    citycode: string,
    options?: NetworkLookupOptions,
  ): Promise<ListDistributionNetworksResultDto>;
};
