export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterUserInput {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
}

export interface AuthTokensResult {
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
  user: {
    id: string;
    email: string;
    fullName: string;
    role: string;
    avatarUrl: string | null;
    isActive: boolean;
  };
}
