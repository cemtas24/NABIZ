import * as Contacts from 'expo-contacts';
import * as Crypto from 'expo-crypto';
import { supabase } from './supabase';

function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('90') && digits.length === 12) return `+${digits}`;
  if (digits.startsWith('0') && digits.length === 11) return `+90${digits.slice(1)}`;
  if (digits.length === 10) return `+90${digits}`;
  return `+${digits}`;
}

async function hashPhone(phone: string): Promise<string> {
  return await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    phone
  );
}

export async function requestContactsPermission(): Promise<boolean> {
  const { status } = await Contacts.requestPermissionsAsync();
  return status === 'granted';
}

export async function syncContacts(userId: string): Promise<number> {
  const granted = await requestContactsPermission();
  if (!granted) return 0;

  const { data } = await Contacts.getContactsAsync({
    fields: [Contacts.Fields.PhoneNumbers],
  });

  const phones: string[] = [];
  for (const contact of data) {
    if (contact.phoneNumbers) {
      for (const pn of contact.phoneNumbers) {
        if (pn.number) {
          try {
            const normalized = normalizePhone(pn.number);
            if (normalized.length >= 12) {
              phones.push(normalized);
            }
          } catch {
            // skip invalid numbers
          }
        }
      }
    }
  }

  if (phones.length === 0) return 0;

  const hashes = await Promise.all(phones.map(hashPhone));

  const { data: matchedUsers, error } = await (supabase.rpc as any)('find_users_by_phone_hashes', {
    hashes,
  });

  if (error || !matchedUsers) return 0;

  const friendInserts = matchedUsers
    .filter((u: { id: string }) => u.id !== userId)
    .map((u: { id: string }) => ({
      user_id: userId,
      friend_id: u.id,
    }));

  if (friendInserts.length === 0) return 0;

  await supabase.from('contacts').upsert(friendInserts, { onConflict: 'user_id,friend_id' });

  return friendInserts.length;
}
