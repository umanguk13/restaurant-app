import { HttpClient, HttpContext, HttpHeaders, HttpParams } from '@angular/common/http';
import { Inject, Injectable } from '@angular/core';
import { Observable, catchError, throwError } from 'rxjs';
import { normalizeApiError } from './api-error';
import { ApiResponse, ListQuery, PagedResponse } from './api.types';
import { API_BASE_URL } from '../tokens/api-base-url.token';

@Injectable({ providedIn: 'root' })
export class ApiClientService {
  constructor(
    private readonly http: HttpClient,
    @Inject(API_BASE_URL) private readonly apiBaseUrl: string,
  ) {}

  get<T>(path: string, query?: ListQuery): Observable<ApiResponse<T>> {
    return this.http.get<ApiResponse<T>>(this.url(path), { params: this.toHttpParams(query) })
      .pipe(catchError(this.normalizeError));
  }

  getRaw<T>(path: string, query?: ListQuery | Record<string, string | number | boolean | undefined>): Observable<T> {
    return this.http.get<T>(this.url(path), { params: this.toHttpParams(query) })
      .pipe(catchError(this.normalizeError));
  }

  getPage<T>(path: string, query?: Record<string, string | number | boolean | undefined>, context?: HttpContext): Observable<PagedResponse<T>> {
    return this.http.get<PagedResponse<T>>(this.url(path), { params: this.toHttpParams(query), context })
      .pipe(catchError(this.normalizeError));
  }

  post<T>(path: string, body: unknown, headers?: HttpHeaders, context?: HttpContext): Observable<ApiResponse<T>> {
    return this.http.post<ApiResponse<T>>(this.url(path), body, { headers, context })
      .pipe(catchError(this.normalizeError));
  }

  postRaw<T>(path: string, body: unknown, headers?: HttpHeaders): Observable<T> {
    return this.http.post<T>(this.url(path), body, { headers })
      .pipe(catchError(this.normalizeError));
  }

  put<T>(path: string, body: unknown): Observable<ApiResponse<T>> {
    return this.http.put<ApiResponse<T>>(this.url(path), body)
      .pipe(catchError(this.normalizeError));
  }

  patch<T>(path: string, body: unknown): Observable<ApiResponse<T>> {
    return this.http.patch<ApiResponse<T>>(this.url(path), body)
      .pipe(catchError(this.normalizeError));
  }

  delete<T>(path: string): Observable<ApiResponse<T>> {
    return this.http.delete<ApiResponse<T>>(this.url(path))
      .pipe(catchError(this.normalizeError));
  }

  private url(path: string): string {
    return `${this.apiBaseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
  }

  private toHttpParams(query?: ListQuery | Record<string, string | number | boolean | undefined>): HttpParams {
    let params = new HttpParams();
    if (!query) return params;
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    }
    return params;
  }

  private readonly normalizeError = (error: unknown) =>
    throwError(() => normalizeApiError(error));
}
