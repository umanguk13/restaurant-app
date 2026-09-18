import swaggerJsdoc from 'swagger-jsdoc';

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'InfraSpace ERP API',
      version: '1.0.0',
      description: 'Comprehensive REST API for real estate ERP system with multi-company support, user management, project handling, inquiry tracking, sales management, and financial operations.',
      contact: {
        name: 'InfraSpace Support',
        email: 'support@infraspace.com',
      },
    },
    servers: [
      {
        url: 'http://localhost:3000/api',
        description: 'Development server',
      },
      {
        url: 'https://api.infraspace.com/api',
        description: 'Production server',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'JWT Authorization header using the Bearer scheme. Example: "Authorization: Bearer {token}"',
        },
      },
      schemas: {
        Error: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              example: false,
            },
            message: {
              type: 'string',
              example: 'Error message',
            },
            error: {
              type: 'string',
              example: 'Error details',
            },
            errors: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  field: { type: 'string' },
                  message: { type: 'string' },
                },
              },
            },
          },
        },
        AuthResponse: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              example: true,
            },
            token: {
              type: 'string',
              example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
            },
            user: {
              type: 'object',
              properties: {
                user_id: { type: 'number' },
                username: { type: 'string' },
                company_id: { type: 'number' },
                role_name: { type: 'string' },
              },
            },
          },
        },
        User: {
          type: 'object',
          properties: {
            user_id: { type: 'number' },
            company_id: { type: 'number' },
            username: { type: 'string' },
            full_name: { type: 'string' },
            email: { type: 'string' },
            role_id: { type: 'number' },
            role_name: { type: 'string' },
            created_at: { type: 'string', format: 'date-time' },
          },
        },
        Company: {
          type: 'object',
          properties: {
            company_id: { type: 'number' },
            company_name: { type: 'string' },
            email: { type: 'string' },
            phone: { type: 'string' },
            address: { type: 'string' },
            city: { type: 'string' },
            state: { type: 'string' },
            pincode: { type: 'string' },
            status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] },
            created_at: { type: 'string', format: 'date-time' },
          },
        },
        Agent: {
          type: 'object',
          properties: {
            agent_id: { type: 'number' },
            company_id: { type: 'number' },
            agent_name: { type: 'string' },
            email: { type: 'string' },
            phone: { type: 'string' },
            address: { type: 'string' },
            commission_rate: { type: 'number' },
            status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] },
            created_at: { type: 'string', format: 'date-time' },
          },
        },
        Customer: {
          type: 'object',
          properties: {
            customer_id: { type: 'number' },
            company_id: { type: 'number' },
            full_name: { type: 'string' },
            email: { type: 'string' },
            phone: { type: 'string' },
            address: { type: 'string' },
            city: { type: 'string' },
            state: { type: 'string' },
            pincode: { type: 'string' },
            aadhar_number: { type: 'string' },
            pan_number: { type: 'string' },
            created_at: { type: 'string', format: 'date-time' },
          },
        },
        Project: {
          type: 'object',
          properties: {
            project_id: { type: 'number' },
            company_id: { type: 'number' },
            project_name: { type: 'string' },
            location: { type: 'string' },
            description: { type: 'string' },
            total_units: { type: 'number' },
            start_date: { type: 'string', format: 'date' },
            expected_completion: { type: 'string', format: 'date' },
            status: { type: 'string', enum: ['PLANNING', 'ACTIVE', 'COMPLETED', 'CANCELLED'] },
            created_at: { type: 'string', format: 'date-time' },
          },
        },
        Unit: {
          type: 'object',
          properties: {
            unit_id: { type: 'number' },
            project_id: { type: 'number' },
            unit_number: { type: 'string' },
            unit_type: { type: 'string', enum: ['FLAT', 'PLOT'] },
            size_sqft: { type: 'number' },
            base_price: { type: 'number' },
            status: { type: 'string', enum: ['AVAILABLE', 'BOOKED', 'SOLD'] },
            created_at: { type: 'string', format: 'date-time' },
          },
        },
        Inquiry: {
          type: 'object',
          properties: {
            inquiry_id: { type: 'number' },
            customer_id: { type: 'number' },
            unit_id: { type: 'number' },
            agent_id: { type: 'number' },
            inquiry_date: { type: 'string', format: 'date' },
            inquiry_status: { type: 'string', enum: ['NEW', 'PENDING', 'CONVERTED', 'REJECTED'] },
            created_at: { type: 'string', format: 'date-time' },
          },
        },
        Sale: {
          type: 'object',
          properties: {
            sale_id: { type: 'number' },
            customer_id: { type: 'number' },
            unit_id: { type: 'number' },
            sale_price: { type: 'number' },
            sale_date: { type: 'string', format: 'date' },
            status: { type: 'string', enum: ['BOOKED', 'REGISTERED', 'POSSESSION', 'CANCELLED'] },
            agent_id: { type: 'number' },
            created_at: { type: 'string', format: 'date-time' },
          },
        },
        Payment: {
          type: 'object',
          properties: {
            payment_id: { type: 'number' },
            sale_id: { type: 'number' },
            amount: { type: 'number' },
            payment_date: { type: 'string', format: 'date' },
            payment_method: { type: 'string', enum: ['CASH', 'CHEQUE', 'WIRE_TRANSFER', 'UPI', 'CREDIT_CARD'] },
            status: { type: 'string', enum: ['PENDING', 'VERIFIED', 'REJECTED'] },
            created_at: { type: 'string', format: 'date-time' },
          },
        },
      },
    },
    security: [
      {
        bearerAuth: [],
      },
    ],
  },
  apis: ['./dist/server/routes/*.js'],
};

export const swaggerSpec = swaggerJsdoc(options);
