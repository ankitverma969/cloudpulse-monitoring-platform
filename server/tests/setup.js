process.env.NODE_ENV = 'test';
process.env.PORT = '3000';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/cloudpulse_test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-minimum-32-chars!!';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-minimum-32-chars!';
process.env.BCRYPT_ROUNDS = '4';
process.env.CORS_ORIGIN = 'http://localhost:5173';
process.env.CLIENT_URL = 'http://localhost:5173';
