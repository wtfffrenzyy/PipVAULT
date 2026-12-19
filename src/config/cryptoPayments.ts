export type CryptoNetworkId = 'trc20' | 'erc20' | 'arbitrum';

export interface CryptoNetworkOption {
  id: CryptoNetworkId;
  label: string;
  address: string;
  warning: string;
  sharedAddressNote?: string;
}

/**
 * Direct manual USDT receiving wallets.
 * Pro access is NEVER granted automatically from the client — every transfer
 * is verified on-chain and activated manually from the admin panel.
 */
export const CRYPTO_NETWORKS: readonly CryptoNetworkOption[] = [
  {
    id: 'trc20',
    label: 'Tron (TRC-20)',
    address: 'TEAYztuKwB5vZLvVv2ewqwdiyfWot87dUB',
    warning:
      'Only send USDT on the Tron (TRC-20) network. Sending on any other network may cause permanent loss.',
  },
  {
    id: 'erc20',
    label: 'Ethereum (ERC-20)',
    address: '0xAeaC3534B4A1CB7BbBAB414014A41d32B2636A07',
    warning:
      'Only send USDT on the Ethereum (ERC-20) network. Sending on any other network may cause permanent loss.',
    sharedAddressNote:
      'Note: Ethereum and Arbitrum One use the same 0x address — double-check the network inside your wallet before sending.',
  },
  {
    id: 'arbitrum',
    label: 'Arbitrum One',
    address: '0xAeaC3534B4A1CB7BbBAB414014A41d32B2636A07',
    warning:
      'Only send USDT on the Arbitrum One network (not Ethereum Mainnet or Arbitrum Nova). Sending on the wrong network may cause permanent loss.',
    sharedAddressNote:
      'Note: Ethereum and Arbitrum One use the same 0x address — double-check the network inside your wallet before sending.',
  },
] as const;

export const DEFAULT_CRYPTO_NETWORK_ID: CryptoNetworkId = 'trc20';

export const CRYPTO_SUPPORT_LINKS = {
  // You can swap this anytime for your direct Telegram DM URL (e.g. 'https://t.me/<handle>')
  telegramUrl: 'https://t.me/+5HXiZJ86Hic2ODhl',
  telegramChannelUrl: 'https://t.me/pipvaultjournal',
  discordUrl: 'https://discord.gg/Cj6mdzExQ',
  supportEmail: 'support@pipvaultjournal.com',
} as const;

export function findCryptoNetwork(id: CryptoNetworkId): CryptoNetworkOption {
  return CRYPTO_NETWORKS.find((net) => net.id === id) ?? CRYPTO_NETWORKS[0];
}

export function buildCryptoVerificationMessage(params: {
  email: string;
  amountUsd: number;
  networkLabel: string;
  address: string;
}): string {
  const cleanEmail = params.email.trim();
  const displayEmail = cleanEmail || '(enter your PipVault email)';
  return [
    'PipVault Pro — Crypto Payment Verification',
    `Email: ${displayEmail}`,
    'Plan: PipVault Pro (Monthly)',
    `Amount: $${params.amountUsd.toFixed(2)} USDT`,
    `Network: ${params.networkLabel}`,
    `To Address: ${params.address}`,
    'TxID / Hash: [paste here]',
  ].join('\n');
}
