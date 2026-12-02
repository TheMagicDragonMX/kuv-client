import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '@environment';
import { FeedCreation, FeedParams } from '../../models';
import { FeedHttpService } from '../http/feed.http.service';

/**
 * What the components use to read the categories of the feed. The calls are made by
 * `FeedHttpService`; this one gives the pictures of the authors their whole address, since the API
 * answers with a path on itself.
 */
@Injectable({ providedIn: 'root' })
export class FeedService {
	/**
	 * Makes the calls to the feed endpoints.
	 */
	private readonly http = inject(FeedHttpService);

	/**
	 * The top creation, which the home page shows big above the categories, or null when there is
	 * no public creation yet.
	 */
	topCreation (): Observable<FeedCreation | null> {
		return this.http.topCreation().pipe(
			map((creation) => creation ? this.withPhoto(creation) : null),
		);
	}

	/**
	 * The newest public creations, the most recent first.
	 */
	newCreations (params: FeedParams = {}): Observable<FeedCreation[]> {
		return this.http.newCreations(params).pipe(
			map((creations) => creations.map((creation) => this.withPhoto(creation))),
		);
	}

	/**
	 * The public creations most liked of the month (the likes of the last 30 days), the most liked
	 * first. Only the ones liked in those days are in it.
	 */
	monthCreations (params: FeedParams = {}): Observable<FeedCreation[]> {
		return this.http.monthCreations(params).pipe(
			map((creations) => creations.map((creation) => this.withPhoto(creation))),
		);
	}

	/**
	 * The public creations most liked ever, the most liked first. Only the ones with a like are in
	 * it.
	 */
	allTimeCreations (params: FeedParams = {}): Observable<FeedCreation[]> {
		return this.http.allTimeCreations(params).pipe(
			map((creations) => creations.map((creation) => this.withPhoto(creation))),
		);
	}

	/**
	 * The newest public creations of the users the signed-in user follows, the most recent first.
	 */
	followingCreations (params: FeedParams = {}): Observable<FeedCreation[]> {
		return this.http.followingCreations(params).pipe(
			map((creations) => creations.map((creation) => this.withPhoto(creation))),
		);
	}

	/**
	 * A creation with the whole address of its author's picture, since the API answers with a path
	 * on itself.
	 */
	private withPhoto (creation: FeedCreation): FeedCreation {
		return creation.authorPhoto ? { ...creation, authorPhoto: `${environment.apiUrl}${creation.authorPhoto}` } : creation;
	}
}
