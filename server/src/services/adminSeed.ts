import bcrypt from 'bcryptjs';
import { User } from '../models/User';
import { config } from '../config';

// Makes sure an admin account exists (from ADMIN_EMAIL / ADMIN_PASSWORD).
// Public signup always creates "fan" accounts, so this is the only way to get an admin.
export async function seedAdmin(): Promise<void> {
  if (!config.adminEmail || !config.adminPassword) {
    console.warn('[admin] ADMIN_EMAIL / ADMIN_PASSWORD not set: no admin account');
    return;
  }
  const email = config.adminEmail.toLowerCase();
  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.role !== 'admin') {
      existing.role = 'admin';
      await existing.save();
    }
    return;
  }
  await User.create({
    email,
    name: 'Admin',
    role: 'admin',
    passwordHash: await bcrypt.hash(config.adminPassword, 10),
  });
  console.log(`[admin] created admin account ${email}`);
}
