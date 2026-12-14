# Adv Sewa - Firebase setup (Supabase hata diya gaya hai)

Ye app ab sirf Firebase use karta hai: Authentication + Firestore.
Images (payment screenshots, avatar, ID, QR) compress hokar Firestore documents ke andar store hote hain.

## 1. Firestore chalu karein
Firebase console -> project `adv-sewa` -> Build -> Firestore Database -> Create database
(production mode, region: `asia-south1` ya jo available ho).

## 2. Rules publish karein
Firestore Database -> Rules tab -> `firestore.rules` file ka poora text paste karein -> Publish.

## 3. Admin account banayein (ek baar)
1. Authentication -> Users -> Add user
   - Email: `advsewa@gmail.com` (the app also still accepts the older `admin@advsewa.app`)
   - Password: aapka admin password (yehi app mein 3-tap par poocha jayega)
2. Us user ka **User UID** copy karein.
3. Firestore Database -> Start collection -> Collection ID: `admins`
   - Document ID: wahi UID
   - Ek field daalein: `role` (string) = `admin`

Admin password badalna ho to Authentication -> Users -> us user par "Reset password" / naya user banakar naya UID `admins` mein daalein.

## 4. Pehli baar admin login
Logo par 3 tap -> password -> Admin dashboard. Pehli login par courts, work types aur payment settings apne aap ban jate hain.

## 5. Advocate / Clerk
Naye signup demo OTP (123456) ke saath chalte hain. Login mobile number + password se hota hai.
Purane Supabase ka data (orders, notifications...) naye Firestore mein nahi aata.
