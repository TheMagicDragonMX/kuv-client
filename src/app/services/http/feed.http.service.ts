import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '@environment';
import { FeedCreation, FeedParams } from '../../models';

/**
 * Talks to the API's feed endpoints, one for each category of the home page. It only makes the
 * calls: adjusting the answers is up to `FeedService`.
 */
@Injectable({ providedIn: 'root' })
export class FeedHttpService {
	/**
	 * Sends the HTTP requests.
	 */
	private readonly http = inject(HttpClient);

	/**
	 * Address of the feed endpoints.
	 */
	private readonly endpoint = `${environment.apiUrl}/feed`;

	/**
	 * The top creation, which the home page shows big above the categories, or null when there is
	 * no public creation yet (the API answers 204 with no body).
	 */
	topCreation (): Observable<FeedCreation | null> {
		return this.http.get<FeedCreation | null>(`${this.endpoint}/top`).pipe(
			tap((response) => console.log('Top creation of the feed', response)),
		);
	}

	/**
	 * The newest public creations, the most recent first.
	 */
	newCreations (params: FeedParams = {}): Observable<FeedCreation[]> {
		return this.http.get<FeedCreation[]>(`${this.endpoint}/new`, { params: this.query(params) }).pipe(
			tap((response) => console.log('New creations of the feed', response)),
		);
	}

	/**
	 * The public creations most liked of the month (the likes of the last 30 days), the most liked
	 * first. Only the ones liked in those days are in it.
	 */
	monthCreations (params: FeedParams = {}): Observable<FeedCreation[]> {
		return this.http.get<FeedCreation[]>(`${this.endpoint}/month`, { params: this.query(params) }).pipe(
			tap((response) => console.log('Most liked creations of the month', response)),
		);
	}

	/**
	 * The public creations most liked ever, the most liked first. Only the ones with a like are in
	 * it.
	 */
	allTimeCreations (params: FeedParams = {}): Observable<FeedCreation[]> {
		return this.http.get<FeedCreation[]>(`${this.endpoint}/all-time`, { params: this.query(params) }).pipe(
			tap((response) => console.log('Most liked creations ever', response)),
		);
	}

	/**
	 * The newest public creations of the users the signed-in user follows, the most recent first.
	 */
	followingCreations (params: FeedParams = {}): Observable<FeedCreation[]> {
		return this.http.get<FeedCreation[]>(`${this.endpoint}/following`, { params: this.query(params) }).pipe(
			tap((response) => console.log('Creations of the users followed', response)),
		);
	}

	/**
	 * The query of a list of the feed: the limit, when one is given.
	 */
	private query (params: FeedParams): HttpParams {
		return undefined === params.limit ? new HttpParams() : new HttpParams().set('limit', params.limit);
	}
}
