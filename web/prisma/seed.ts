import { PrismaClient } from '@prisma/client';
import bcryptjs from 'bcryptjs';

const prisma = new PrismaClient();

const PERMISSIONS = [
  'employees:read',
  'employees:write',
  'conversations:read',
  'conversations:write',
  'departments:read',
  'departments:write',
  'branches:read',
  'branches:write',
  'roles:read',
  'roles:write',
  'reports:read',
];

async function main() {
  console.log('Seeding database…');

  // Organization
  const org = await prisma.organization.upsert({
    where: { id: 'org-mahd-001' },
    update: {},
    create: { id: 'org-mahd-001', name: 'MAHD Hotel Group' },
  });

  // Hotel
  const hotel = await prisma.hotel.upsert({
    where: { id: 'hotel-makkah-001' },
    update: {},
    create: {
      id: 'hotel-makkah-001',
      organizationId: org.id,
      name: 'Hotel Al-Masjid Al-Haram',
    },
  });

  // Branch
  const branch = await prisma.branch.upsert({
    where: { id: 'branch-main-001' },
    update: {},
    create: { id: 'branch-main-001', hotelId: hotel.id, name: 'Main Branch' },
  });

  // Departments
  for (const name of ['Sales', 'Reservations', 'Reception']) {
    const id = `dept-${name.toLowerCase()}-001`;
    await prisma.department.upsert({
      where: { id },
      update: {},
      create: { id, branchId: branch.id, name },
    });
  }

  // Permissions
  for (const name of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { name },
      update: {},
      create: { name, description: `Allow ${name.replace(':', ' ')}` },
    });
  }

  // ADMIN role
  const adminRole = await prisma.role.upsert({
    where: { id: 'role-admin-001' },
    update: {},
    create: { id: 'role-admin-001', organizationId: org.id, name: 'ADMIN' },
  });

  // Grant all permissions to ADMIN
  const allPerms = await prisma.permission.findMany();
  for (const perm of allPerms) {
    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionId: { roleId: adminRole.id, permissionId: perm.id },
      },
      update: {},
      create: { roleId: adminRole.id, permissionId: perm.id },
    });
  }

  // Admin employee
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'Admin@Platform2024!';
  const passwordHash = await bcryptjs.hash(adminPassword, 12);

  const admin = await prisma.employee.upsert({
    where: { email: 'admin@hotel-platform.local' },
    update: {},
    create: {
      organizationId: org.id,
      branchId: branch.id,
      email: 'admin@hotel-platform.local',
      name: 'Platform Administrator',
      passwordHash,
      isActive: true,
    },
  });

  await prisma.employeeRole.upsert({
    where: {
      employeeId_roleId: { employeeId: admin.id, roleId: adminRole.id },
    },
    update: {},
    create: { employeeId: admin.id, roleId: adminRole.id },
  });

  console.log('Seed complete.');
  console.log('  Admin email   :', admin.email);
  console.log('  Admin password:', adminPassword);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
