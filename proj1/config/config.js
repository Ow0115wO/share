export const config = {
  mongodb: {
    uri: 'mongodb://localhost:27017/volunteerhub',
  },
  jwt: {
    secret: 'jwt_secret',
    expiresIn: '1d'
  },
  server: {
    port: 4545,
    env: 'development'
  },
  session: {
    secret: 'session_secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: false, // Set to true if using HTTPS
      httpOnly: true,
      maxAge: 24 * 60 * 60 * 1000,
      sameSite: 'lax',
      path: '/'
    }
  },
  password: {
    minLength: 8,
    maxLength: 16,
    requireLetter: true
  },
  pagination: {
    defaultLimit: 10,
    maxLimit: 100
  },
  upload: {
    maxSize: 5 * 1024 * 1024,
    allowedTypes: ['image/jpeg', 'image/png', 'image/gif']
  },
};

export default config;
