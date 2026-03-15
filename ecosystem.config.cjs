module.exports = {
  apps: [
    {
      name: 'bookmyartist',
      script: 'npx',
      args: 'wrangler pages dev dist --d1=bookmyartist-production --local --ip 0.0.0.0 --port 3000',
      cwd: '/home/user/webapp',
      env: {
        NODE_ENV: 'development',
        PORT: 3000,
        JWT_SECRET: 'bma_jwt_secret_2024_secure',
        ADMIN_EMAIL: 'admin@bookmyartist.in',
        ADMIN_PASSWORD: 'Admin@123'
      },
      watch: false,
      instances: 1,
      exec_mode: 'fork'
    }
  ]
}
