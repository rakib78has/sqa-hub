export interface SandboxCard {
  id: string;
  provider: 'Stripe' | 'Visa' | 'Mastercard' | 'SSLCommerz';
  scenario: string;
  number: string;
  exp: string;
  cvv: string;
  outcome: 'success' | '3ds' | 'decline';
}

export const SANDBOX_CARDS: SandboxCard[] = [
  {
    id: 'stripe-success',
    provider: 'Stripe',
    scenario: 'Visa Success (Standard)',
    number: '4242424242424242',
    exp: '12/30',
    cvv: '424',
    outcome: 'success'
  },
  {
    id: 'stripe-3ds',
    provider: 'Stripe',
    scenario: '3D Secure Challenge Required',
    number: '4000002500003155',
    exp: '12/30',
    cvv: '315',
    outcome: '3ds'
  },
  {
    id: 'stripe-insufficient',
    provider: 'Stripe',
    scenario: 'Insufficient Funds Decline',
    number: '4000000000009995',
    exp: '12/30',
    cvv: '999',
    outcome: 'decline'
  },
  {
    id: 'stripe-expired',
    provider: 'Stripe',
    scenario: 'Expired Card Decline',
    number: '4000000000000069',
    exp: '01/20',
    cvv: '069',
    outcome: 'decline'
  },
  {
    id: 'mc-success',
    provider: 'Mastercard',
    scenario: 'Mastercard Success',
    number: '5555555555554444',
    exp: '08/29',
    cvv: '555',
    outcome: 'success'
  },
  {
    id: 'ssl-test',
    provider: 'SSLCommerz',
    scenario: 'BD Gateway Sandbox Visa',
    number: '4111111111111111',
    exp: '11/29',
    cvv: '123',
    outcome: 'success'
  }
];
