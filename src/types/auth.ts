export type UserRole = "Administrador" | "Usuario Comprador" | "Programador T1" | "Chofer";

export interface AppUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar?: string;
}
