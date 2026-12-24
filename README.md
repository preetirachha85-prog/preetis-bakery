# Preeti's Bakery

Production-oriented React, Tailwind CSS and Supabase bakery storefront.

## Setup

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and set the public Supabase URL and anon key.
4. Create a Supabase project.
5. Apply every SQL file in `supabase/migrations` in filename order in the Supabase SQL editor.
6. Create the first admin account through Supabase Authentication, then insert that user's UUID into `public.admin_users`.
7. Run `npm run dev`, then open the **Network** URL Vite prints on your phone. Keep the phone and computer on the same Wi-Fi network; allow Node.js through the computer's firewall if prompted.

Never put a Supabase service-role key or Razorpay secret in frontend environment variables.

## Supabase configuration

- RLS policies restrict private customer records and administrator controls.
- The customer admin-view migration syncs account email and registration records into `profiles`; admins can view registered customers and order counts but never passwords.
- The admin-check RPC migration exposes the RLS-safe `is_admin()` check to authenticated sessions and reloads the Supabase API schema cache.
- The categories/affiliate repair migration seeds Cakes, Cupcakes and Chocolates and may preserve historical affiliate tables from earlier versions.
- The core schema repair migration adds missing product fields and customer/order tables without deleting existing records.
- Migration 009 adds one configurable fixed home-delivery charge and supports pickup orders. Admins manage the fee in **Admin → Delivery**.
- At checkout, customers choose home delivery or pickup and a preferred date and time (without time slots). Pickup does not require an address or add a delivery fee; home delivery requires an address and adds the saved fixed charge.
- In **Admin → Products**, optional sizes and add-ons can be added with separate name and whole-rupee price fields. Customers can choose a size and optional extras such as candles or gift tags; prices are validated and recalculated by the order RPC. Migration 010 enables this order handling.
- The affiliate feature has been removed from the storefront and new orders; existing affiliate/commission database records are retained.
- The product image storage migration enables the public product-image bucket and limits uploads, changes and deletions to authorized admins. Product photos can be JPG, PNG or WebP up to 5 MB.
- Public catalogue and settings are readable only when active.
- The migration creates public product and add-on image buckets.
- Production order creation uses a Supabase RPC that recalculates totals, verifies variants, coupons, preparation times and the fixed delivery charge from server-side tables.

## Razorpay

Use Razorpay test-mode key ID in `VITE_RAZORPAY_KEY_ID`. Store the Razorpay secret only in Supabase Edge Function secrets. Verify payments server-side before marking an order paid or confirmed.

## Admin setup

1. Sign up the intended administrator.
2. Copy the auth user UUID.
3. Insert it with:
   `insert into public.admin_users (user_id, role) values ('UUID', 'admin');`
4. Open **Admin → Delivery** to set your fixed home-delivery charge.

## Email confirmation

To let users register and sign in without checking email, open **Authentication → Providers → Email** in Supabase and turn off **Confirm email**. The registration page will sign the user in immediately when Supabase returns a session. Disabling confirmation makes it possible to register using an email address the user has not verified; consider keeping it enabled for a public production store.


## Build and deployment

- `npm run build`
- `npm run preview`
- Deploy `dist` to Vercel, Netlify or another SPA-compatible host.
- Configure SPA fallback routing to `index.html`.
