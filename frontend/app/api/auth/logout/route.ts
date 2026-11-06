import { NextRequest, NextResponse } from 'next/server';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';

export async function POST(request: NextRequest) {
  try {
    const token = request.cookies.get('auth_token')?.value;

    if (!token) {
      // Clear cookie even if no token
      const response = NextResponse.json({ message: 'Logged out' });
      response.cookies.delete('auth_token');
      return response;
    }

    const response = await fetch(`${API_BASE_URL}/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    });

    const data = await response.json();

    // Clear the cookie regardless of API response
    const cookieResponse = NextResponse.json(data);
    cookieResponse.cookies.delete('auth_token');

    return cookieResponse;
  } catch (error) {
    // Clear cookie even on error
    const response = NextResponse.json(
      { error: 'Network error. Please try again.' },
      { status: 500 }
    );
    response.cookies.delete('auth_token');
    return response;
  }
}
