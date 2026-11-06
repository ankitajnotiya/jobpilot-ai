const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';

export interface ApiResponse<T> {
  data?: T;
  error?: string;
  message?: string;
}

export interface User {
  id: number;
  name: string;
  email: string;
}

export interface LoginResponse {
  user: User;
  token: string;
}

export interface SignupResponse {
  user_id: number;
  message: string;
}

export interface DashboardStats {
  applied_7d: number;
  applied_today: number;
  daily_limit: number;
  shortlisted: number;
  interviews: number;
  waiting_approval: number;
}

export interface JobMatch {
  id: number;
  role: string;
  company: string;
  source: string;
  match: number;
}

export interface Portal {
  name: string;
  status: string;
  tone: 'green' | 'amber' | 'red';
}

export interface PortalConnection {
  name: string;
  status: string;
}

export interface Job {
  id: number;
  role: string;
  company: string;
  location: string;
  salary: [number, number];
  experience: string;
  source: string;
  sourceGroup: string;
  match: number;
  skills: string[];
  applied?: boolean;
}

export interface Application {
  id: number;
  role: string;
  company: string;
  source?: string;
  note?: string;
  status?: string;
  stage: string;
}

export interface UserProfile {
  name: string;
  email: string;
  phone: string;
  location: string;
  experience: string;
  notice: string;
  summary: string;
}

export interface Answer {
  id: number;
  question: string;
  answer: string;
  type: 'Fact' | 'Review';
}

class ApiClient {
  private getHeaders(): HeadersInit {
    const token = typeof window !== 'undefined' ? localStorage.getItem('authToken') : null;
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    return headers;
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {},
    useSessionProxy = false
  ): Promise<ApiResponse<T>> {
    try {
      const response = await fetch(
        useSessionProxy ? `/api${endpoint}` : `${API_BASE_URL}${endpoint}`,
        {
          ...options,
          headers: {
            ...(useSessionProxy ? { 'Content-Type': 'application/json' } : this.getHeaders()),
            ...options.headers,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        return { error: data.error || 'Request failed' };
      }

      return { data };
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'Network error' };
    }
  }

  // Auth endpoints
  async login(email: string, password: string): Promise<ApiResponse<LoginResponse>> {
    return this.request<LoginResponse>('/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  }

  async signup(name: string, email: string, password: string): Promise<ApiResponse<SignupResponse>> {
    return this.request<SignupResponse>('/signup', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });
  }

  async forgotPassword(email: string): Promise<ApiResponse<{ token: string }>> {
    return this.request<{ token: string }>('/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  async resetPassword(token: string, password: string): Promise<ApiResponse<{ message: string }>> {
    return this.request<{ message: string }>('/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, password }),
    });
  }

  // Dashboard endpoints
  async getDashboardStats(): Promise<ApiResponse<DashboardStats>> {
    return this.request<DashboardStats>('/dashboard/stats');
  }

  async getTopMatches(): Promise<ApiResponse<JobMatch[]>> {
    return this.request<JobMatch[]>('/dashboard/matches');
  }

  async getPortals(): Promise<ApiResponse<PortalConnection[]>> {
    return this.request<PortalConnection[]>('/dashboard/portals', {}, true);
  }

  async updatePortalConnection(portalName: string, status: 'connected' | 'reauth_required' | 'disconnected'): Promise<ApiResponse<PortalConnection>> {
    return this.request<PortalConnection>('/dashboard/portals', {
      method: 'POST',
      body: JSON.stringify({ portal_name: portalName, status }),
    }, true);
  }

  // Jobs endpoints
  async getJobs(filters?: {
    search?: string;
    location?: string;
    minSalary?: number;
    maxSalary?: number;
    experience?: string;
    sources?: string[];
    minimumMatch?: number;
    hideApplied?: boolean;
    remoteOnly?: boolean;
    sortBy?: string;
  }): Promise<ApiResponse<Job[]>> {
    const params = new URLSearchParams();
    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          if (Array.isArray(value)) {
            value.forEach(v => params.append(key, v));
          } else {
            params.append(key, String(value));
          }
        }
      });
    }

    const query = params.toString();
    return this.request<Job[]>(`/jobs${query ? `?${query}` : ''}`);
  }

  async saveJob(jobId: number): Promise<ApiResponse<{ message: string }>> {
    return this.request<{ message: string }>(`/jobs/${jobId}/save`, {
      method: 'POST',
    });
  }

  async unsaveJob(jobId: number): Promise<ApiResponse<{ message: string }>> {
    return this.request<{ message: string }>(`/jobs/${jobId}/save`, {
      method: 'DELETE',
    });
  }

  async addToQueue(jobId: number): Promise<ApiResponse<{ message: string }>> {
    return this.request<{ message: string }>(`/jobs/${jobId}/queue`, {
      method: 'POST',
    });
  }

  // Tracker endpoints
  async getApplications(): Promise<ApiResponse<Application[]>> {
    return this.request<Application[]>('/applications');
  }

  async updateApplicationStatus(
    applicationId: number,
    status: string
  ): Promise<ApiResponse<{ message: string }>> {
    return this.request<{ message: string }>(`/applications/${applicationId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  }

  // Profile endpoints
  async getProfile(): Promise<ApiResponse<UserProfile>> {
    return this.request<UserProfile>('/profile');
  }

  async updateProfile(profile: Partial<UserProfile>): Promise<ApiResponse<{ message: string }>> {
    return this.request<{ message: string }>('/profile', {
      method: 'PATCH',
      body: JSON.stringify(profile),
    });
  }

  async getSkills(): Promise<ApiResponse<string[]>> {
    return this.request<string[]>('/profile/skills');
  }

  async addSkill(skill: string): Promise<ApiResponse<{ message: string }>> {
    return this.request<{ message: string }>('/profile/skills', {
      method: 'POST',
      body: JSON.stringify({ skill }),
    });
  }

  async removeSkill(skill: string): Promise<ApiResponse<{ message: string }>> {
    return this.request<{ message: string }>(`/profile/skills/${encodeURIComponent(skill)}`, {
      method: 'DELETE',
    });
  }

  // Resume endpoints
  async getAnswers(): Promise<ApiResponse<Answer[]>> {
    return this.request<Answer[]>('/resume/answers');
  }

  async addAnswer(question: string, answer: string, type: 'Fact' | 'Review'): Promise<ApiResponse<{ message: string }>> {
    return this.request<{ message: string }>('/resume/answers', {
      method: 'POST',
      body: JSON.stringify({ question, answer, type }),
    });
  }

  async updateAnswer(answerId: number, answer: string): Promise<ApiResponse<{ message: string }>> {
    return this.request<{ message: string }>(`/resume/answers/${answerId}`, {
      method: 'PATCH',
      body: JSON.stringify({ answer }),
    });
  }

  async deleteAnswer(answerId: number): Promise<ApiResponse<{ message: string }>> {
    return this.request<{ message: string }>(`/resume/answers/${answerId}`, {
      method: 'DELETE',
    });
  }

  async uploadResume(file: File): Promise<ApiResponse<{ message: string; filename: string }>> {
    const formData = new FormData();
    formData.append('resume', file);

    const token = typeof window !== 'undefined' ? localStorage.getItem('authToken') : null;
    const headers: HeadersInit = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/resume/upload`, {
        method: 'POST',
        headers,
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        return { error: data.error || 'Upload failed' };
      }

      return { data };
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'Network error' };
    }
  }

  async generateTailoredResume(targetRole: string): Promise<ApiResponse<{ message: string; url: string }>> {
    return this.request<{ message: string; url: string }>('/resume/generate', {
      method: 'POST',
      body: JSON.stringify({ targetRole }),
    });
  }
}

export const api = new ApiClient();
