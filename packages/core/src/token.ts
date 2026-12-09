// ATHX token as deployed (read from the shipped AthleteCoin app).
// Public information only. The treasury PRIVATE KEY must never be in app code —
// it lives only in the rewards server's environment (TREASURY_PRIVATE_KEY).
export const ATHX_TOKEN = {
  symbol: 'ATHX',
  name: 'AthleteCoin',
  chainId: 1, // Ethereum mainnet
  address: '0x6965D89A308562a29Fa73941994C2fAD149671cb',
  explorer: 'https://etherscan.io/token/0x6965D89A308562a29Fa73941994C2fAD149671cb',
} as const;

export const ERC20_MIN_ABI = [
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
  'function balanceOf(address) view returns (uint256)',
  'function transfer(address to, uint256 amount) returns (bool)',
  'event Transfer(address indexed from, address indexed to, uint256 value)',
] as const;

export function isEthAddress(a: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(a);
}

export function shortAddress(a: string): string {
  return a.length > 12 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a;
}
