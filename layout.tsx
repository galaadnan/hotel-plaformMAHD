generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// ── Multi-tenant hierarchy ─────────────────────────────────────────────────

model Organization {
  id        String   @id @default(uuid())
  name      String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  hotels    Hotel[]
  employees Employee[]
  roles     Role[]
}

model Hotel {
  id             String   @id @default(uuid())
  organizationId String
  name           String
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  organization Organization @relation(fields: [organizationId], references: [id])
  branches     Branch[]
}

model Branch {
  id        String   @id @default(uuid())
  hotelId   String
  name      String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  hotel       Hotel        @relation(fields: [hotelId], references: [id])
  departments Department[]
  employees   Employee[]
}

model Department {
  id        String   @id @default(uuid())
  branchId  String
  name      String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  branch    Branch     @relation(fields: [branchId], references: [id])
  employees Employee[] @relation("EmployeeDepartment")
}

// ── Employees ──────────────────────────────────────────────────────────────

model Employee {
  id             String   @id @default(uuid())
  organizationId String
  branchId       String
  departmentId   String?
  email          String   @unique
  name           String
  passwordHash   String
  isActive       Boolean  @default(true)
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  organization  Organization   @relation(fields: [organizationId], references: [id])
  branch        Branch         @relation(fields: [branchId], references: [id])
  department    Department?    @relation("EmployeeDepartment", fields: [departmentId], references: [id])
  employeeRoles EmployeeRole[]
  refreshTokens RefreshToken[]
}

// ── RBAC ───────────────────────────────────────────────────────────────────

model Role {
  id             String   @id @default(uuid())
  organizationId String
  name           String
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  organization    Organization     @relation(fields: [organizationId], references: [id])
  employeeRoles   EmployeeRole[]
  rolePermissions RolePermission[]
}

model Permission {
  id          String   @id @default(uuid())
  name        String   @unique
  description String?
  createdAt   DateTime @default(now())

  rolePermissions RolePermission[]
}

model EmployeeRole {
  id         String   @id @default(uuid())
  employeeId String
  roleId     String
  assignedAt DateTime @default(now())

  employee Employee @relation(fields: [employeeId], references: [id])
  role     Role     @relation(fields: [roleId], references: [id])

  @@unique([employeeId, roleId])
}

model RolePermission {
  id           String   @id @default(uuid())
  roleId       String
  permissionId String
  assignedAt   DateTime @default(now())

  role       Role       @relation(fields: [roleId], references: [id])
  permission Permission @relation(fields: [permissionId], references: [id])

  @@unique([roleId, permissionId])
}

// ── Auth tokens ────────────────────────────────────────────────────────────

model RefreshToken {
  id         String    @id @default(uuid())
  employeeId String
  tokenHash  String    @unique
  expiresAt  DateTime
  revokedAt  DateTime?
  createdAt  DateTime  @default(now())

  employee Employee @relation(fields: [employeeId], references: [id])
}
