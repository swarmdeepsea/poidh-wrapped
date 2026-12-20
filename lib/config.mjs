// Shared config for the indexer and the server.
export const YEAR = 2026;
export const YEAR_START = Date.UTC(YEAR, 0, 1) / 1000; // 1767225600
export const YEAR_END = Date.UTC(YEAR + 1, 0, 1) / 1000; // 1798761600

export const BOUNTY_URL = 'https://poidh.xyz/base/bounty/1592';
export const POIDH = 'https://poidh.xyz';

// PoidhV3 is deployed at the same address on Base and Arbitrum.
// Ethereum mainnet still points at the older contract in poidh-app's config (utils/config.ts).
export const CHAINS = {
  base: {
    slug: 'base',
    name: 'Base',
    chainId: 8453,
    contract: '0x5555fa783936c260f77385b4e153b9725fef1719',
    rpcs: ['https://base.gateway.tenderly.co'],
    maxRange: 10_000,
    concurrency: 6,
    deployBlock: 41026079, // v3 core creation (2026-01-19)
    bountyOffset: 986, // poidh-app utils/constants.ts BASE_LAST_PRE_V3_BOUNTY
    claimOffset: 5316, // learned from poidh account JSON, verified by npm run check
  },
  arbitrum: {
    slug: 'arbitrum',
    name: 'Arbitrum',
    chainId: 42161,
    contract: '0x5555fa783936c260f77385b4e153b9725fef1719',
    rpcs: ['https://arb1.arbitrum.io/rpc'],
    maxRange: 100_000,
    concurrency: 4,
    deployBlock: null,
    bountyOffset: 180, // ARBITRUM_LAST_PRE_V3_BOUNTY
    claimOffset: 434,
  },
  mainnet: {
    slug: 'mainnet',
    name: 'Ethereum',
    chainId: 1,
    contract: '0xE731dFadBFf20542E10D09D26Fc71445C70d4232',
    rpcs: ['https://rpc.mevblocker.io'],
    maxRange: 10_000,
    concurrency: 3,
    deployBlock: 25088349, // v3 core creation (2026-05-13); mainnet never had v2
    bountyOffset: 0,
    claimOffset: 0, // mainnet never had v2; winning claim ids match onchain ids
  },
};
export const CHAIN_LIST = Object.values(CHAINS);
export const chainById = (id) => CHAIN_LIST.find((c) => c.chainId === Number(id));

export const bountyUrl = (chain, id) => `${POIDH}/${chain}/bounty/${id}`;
export const accountUrl = (addr) => `${POIDH}/account/${addr}`;
