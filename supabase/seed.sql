-- Optional demo catalog so you have something to click through right away.
-- Prices are placeholders — edit them from /admin/dashboard/products.
-- Run after schema.sql.

insert into products (name, slug, short_description, description, duration, price_egp, fulfillment_time, what_you_receive, active, featured, category)
values
  ('ChatGPT Plus', 'chatgpt-plus', 'GPT-4-class model access, faster responses, priority access to new features.',
   'A 1-month ChatGPT Plus subscription, activated on an account you control. We are an independent service provider and are not affiliated with OpenAI.',
   '1 month', 750, '10–30 minutes after payment verification',
   'Activation on your own ChatGPT account, or a ready-to-use account if you request one — confirmed with you before fulfillment.',
   true, true, 'AI & Productivity'),

  ('Canva Pro', 'canva-pro', 'Premium templates, background remover, brand kit, and more storage.',
   'A 1-month Canva Pro subscription. We are an independent service provider and are not affiliated with Canva.',
   '1 month', 350, '10–30 minutes after payment verification',
   'Canva Pro activated on your account via an invite link.',
   true, true, 'Design & Creative'),

  ('Adobe Creative Cloud', 'adobe-creative-cloud', 'Full Creative Cloud, all apps, 1 month.',
   'A 1-month all-apps Adobe Creative Cloud plan. We are an independent service provider and are not affiliated with Adobe.',
   '1 month', 1400, '30–60 minutes after payment verification',
   'Access details for a Creative Cloud all-apps plan, confirmed with you before fulfillment.',
   true, false, 'Design & Creative'),

  ('Spotify Premium', 'spotify-premium', 'Ad-free music, offline downloads, higher audio quality.',
   'A 1-month Spotify Premium subscription. We are an independent service provider and are not affiliated with Spotify.',
   '1 month', 220, '10–30 minutes after payment verification',
   'Spotify Premium activated on your account via an invite link.',
   true, true, 'Music & Audio'),

  ('Netflix', 'netflix', 'Stream shows and movies in HD/UHD depending on plan.',
   'A 1-month Netflix subscription. We are an independent service provider and are not affiliated with Netflix.',
   '1 month', 500, '30–60 minutes after payment verification',
   'Access details confirmed with you before fulfillment, depending on plan availability.',
   true, false, 'Entertainment'),

  ('Shopify', 'shopify', 'Run your online store on the Basic plan.',
   'A 1-month Shopify Basic subscription. We are an independent service provider and are not affiliated with Shopify.',
   '1 month', 1600, '1–2 hours after payment verification',
   'Billing set up on a Shopify store you control, confirmed with you before fulfillment.',
   true, false, 'Development')
on conflict (slug) do nothing;
