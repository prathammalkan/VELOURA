export type OrderStatus =
  | 'Pending Verification'
  | 'Verified'
  | 'Processing'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled';

export type PaymentStatus =
  | 'Unpaid'
  | 'Pending Review'
  | 'Verified'
  | 'Rejected'
  | 'Refunded';

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  compare_at_price?: number | null;
  category: string;
  image: string;
  images?: string[];
  sku?: string | null;
  stock: number;
  low_stock_threshold: number;
  is_featured: boolean;
  is_bestseller: boolean;
  is_active: boolean;
  material?: string;
  weight?: string;
  dimensions?: string;
  created_at?: string;
  updated_at?: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  image_url?: string;
  display_order: number;
  is_active: boolean;
  created_at?: string;
}

export interface CartItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  image?: string;
}

export interface ShippingDetails {
  name: string;
  phone: string;
  address: string;
  city: string;
  pincode: string;
  email?: string;
}

export interface OrderItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  image?: string;
}

export interface Order {
  id: string;
  order_number?: string;
  user_id?: string | null;
  status: OrderStatus;
  total: number;
  subtotal?: number;
  discount_amount?: number;
  shipping_fee?: number;
  coupon_code?: string | null;
  payment_status: PaymentStatus;
  payment_proof_url?: string | null;
  payment_method?: string;
  tracking_number?: string | null;
  admin_notes?: string | null;
  customer_email?: string | null;
  shipping_details?: ShippingDetails | null;
  items: OrderItem[];
  created_at: string;
  updated_at?: string;
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  phone?: string | null;
  address?: Partial<ShippingDetails> | null;
  is_admin: boolean;
  is_active: boolean;
  created_at?: string;
}

export interface Coupon {
  id: string;
  code: string;
  description?: string;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  min_order_amount: number;
  max_discount?: number | null;
  usage_limit?: number | null;
  used_count: number;
  is_active: boolean;
  expires_at?: string | null;
  created_at?: string;
}

export interface Review {
  id: string;
  product_id: string;
  user_id?: string | null;
  author_name: string;
  rating: number;
  title?: string;
  comment: string;
  is_approved: boolean;
  created_at: string;
}

export interface StoreSettings {
  id: number;
  store_name: string;
  announcement_text: string;
  upi_id: string;
  whatsapp_number: string;
  support_email: string;
  support_phone: string;
  gpay_qr_url: string;
  free_shipping_threshold: number;
  shipping_fee: number;
  maintenance_mode: boolean;
  updated_at?: string;
}

export interface NewsletterSubscriber {
  id: string;
  email: string;
  status: 'subscribed' | 'unsubscribed';
  created_at: string;
}

export interface AdminAuditLog {
  id: string;
  admin_id?: string | null;
  admin_email: string;
  action: string;
  entity_type: string;
  entity_id?: string;
  details?: Record<string, unknown>;
  created_at: string;
}
