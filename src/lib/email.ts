export async function sendOrderConfirmationEmail(to: string, orderId: string, amount: number) {
  // In a real app, integrate Resend, Sendgrid, etc.
  void to; void orderId; void amount; // Never print customer PII to logs.
  return true;
}
