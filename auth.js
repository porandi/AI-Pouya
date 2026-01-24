import Google from "next-auth/providers/google";

const allowedEmail = process.env.ALLOWED_EMAIL;

export const authOptions = {
  secret: process.env.AUTH_SECRET,
  session: {
    strategy: "jwt",
  },
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),
  ],
  callbacks: {
    async signIn({ profile }) {
      if (!allowedEmail) return false;
      if (!profile?.email || profile.email !== allowedEmail) return false;
      if (profile.email_verified === false) return false;
      return true;
    },
    async jwt({ token, profile }) {
      if (profile?.email) {
        token.email = profile.email;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token?.email) {
        session.user.email = token.email;
      }
      return session;
    },
  },
};
