import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/prisma';
import { verifyPassword, createAccessToken, createRefreshToken } from '@/lib/auth';

export async function POST(req: NextRequest) {
  // Parse and validate input
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (
    typeof body !== 'object' ||
    body === null ||
    typeof (body as Record<string, unknown>).email !== 'string' ||
    typeof (body as Record<string, unknown>).password !== 'string'
  ) {
    return NextResponse.json(
      { error: 'email and password are required strings' },
      { status: 400 },
    );
  }

  const email = ((body as Record<string, string>).email).toLowerCase().trim();
  const password = (body as Record<string, string>).password;

  // Lookup employee with roles and permissions
  const employee = await prisma.employee.findUnique({
    where: { email },
    include: {
      employeeRoles: {
        include: {
          role: {
            include: {
              rolePermissions: { include: { permission: true } },
            },
          },
        },
      },
    },
  });

  // Constant-time path prevents email enumeration timing attacks.
  const DUMMY_HASH = '$2b$12$invalidhashpaddddddddddddddddddddddddddddddddddddddd0';
  const passwordOk = await verifyPassword(
    password,
    employee?.passwordHash ?? DUMMY_HASH,
  );

  if (!employee || !employee.isActive || !passwordOk) {
    return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
  }

  // Issue access token (15 min, returned to caller)
  const accessToken = await createAccessToken({
    sub: employee.id,
    email: employee.email,
    organizationId: employee.organizationId,
    branchId: employee.branchId,
  });

  // Issue refresh token (7 days, stored as hash in DB, sent in httpOnly cookie)
  const { token: refreshToken, hash: tokenHash } = createRefreshToken();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await prisma.refreshToken.create({
    data: { employeeId: employee.id, tokenHash, expiresAt },
  });

  const cookieStore = await cookies();
  cookieStore.set('refresh_token', refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/auth',
    expires: expiresAt,
  });

  const permissions = employee.employeeRoles.flatMap((er) =>
    er.role.rolePermissions.map((rp) => rp.permission.name),
  );

  return NextResponse.json({
    accessToken,
    employee: {
      id: employee.id,
      email: employee.email,
      name: employee.name,
      organizationId: employee.organizationId,
      branchId: employee.branchId,
      permissions,
    },
  });
}
