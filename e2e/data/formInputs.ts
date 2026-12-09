export const CSV_ROW = {
  dataset: 'email,fullname,phone\ncsv1@example.com,CSV Row One,+8801712345678',
  email: 'csv1@example.com',
  fullname: 'CSV Row One'
} as const;

export const STRIPE_3DS_CARD = {
  id: 'stripe-3ds',
  number: '4000002500003155',
  exp: '12/30',
  cvv: '315'
} as const;

export const OTP_SMS = {
  message: 'Use OTP 739104 to confirm checkout.',
  code: '739104'
} as const;

export const ENV_SPOOF = {
  date: '2030-06-15T12:00:00.000Z',
  timezone: 'Asia/Dhaka',
  /** Dhaka latitude the spoofer injects */
  latitude: '23.8103'
} as const;
