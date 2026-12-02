import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '@environment';
import { ProgramFile } from '../../cube';
import { CreationFormPayload, CreationParams, CreationVisibilityPayload, FeedCreation, UserCreation, UserCreationDetail, UserParams } from '../../models';

/**
 * Talks to the API's creation endpoints. It only makes the calls: building the form data and
 * parsing the answers is up to `CreationsService`.
 */
@Injectable({ providedIn: 'root' })
export class CreationsHttpService {
	/**
	 * Sends the HTTP requests.
	 */
	private readonly http = inject(HttpClient);

	/**
	 * Address of the creation endpoints.
	 */
	private readonly endpoint = `${environment.apiUrl}/creations`;

	/**
	 * Lists all creations of the signed-in user.
	 */
	getMyCreations (): Observable<UserCreation[]> {
		return this.http.get<UserCreation[]>(`${this.endpoint}/me`).pipe(
			tap((response) => console.log('My creations', response)),
		);
	}

	/**
	 * Lists creations of a specific user.
	 * If viewing another user, the server only returns their public creations.
	 */
	getUserCreations (params: UserParams): Observable<UserCreation[]> {
		return this.http.get<UserCreation[]>(`${this.endpoint}/user/${params.id}`).pipe(
			tap((response) => console.log('Creations of a user', response)),
		);
	}

	/**
	 * Gets a creation by its id, with its program file.
	 */
	getCreation (params: CreationParams): Observable<UserCreationDetail> {
		return this.http.get<UserCreationDetail>(`${this.endpoint}/${params.id}`).pipe(
			tap((response) => console.log('Creation by id', response)),
		);
	}

	/**
	 * What describes a creation, without its program: its author (with the path of their picture)
	 * and its likes, like a creation of the feed.
	 */
	getCreationInfo (params: CreationParams): Observable<FeedCreation> {
		return this.http.get<FeedCreation>(`${this.endpoint}/${params.id}/info`).pipe(
			tap((response) => console.log('Info of a creation', response)),
		);
	}

	/**
	 * The program file of a creation alone, as the API stores it.
	 */
	getProgramFile (params: CreationParams): Observable<ProgramFile> {
		return this.http.get<ProgramFile>(`${this.endpoint}/${params.id}/program`).pipe(
			tap((response) => console.log('Program file of a creation', response)),
		);
	}

	/**
	 * Downloads the video file of a creation.
	 */
	getVideoBlob (params: CreationParams): Observable<Blob> {
		return this.http.get(`${this.endpoint}/${params.id}/video`, { responseType: 'blob' }).pipe(
			tap((response) => console.log('Video of a creation', response)),
		);
	}

	/**
	 * Changes whether a creation is public or private.
	 */
	setVisibility (params: CreationParams, payload: CreationVisibilityPayload): Observable<UserCreation> {
		return this.http.patch<UserCreation>(`${this.endpoint}/${params.id}/visibility`, payload).pipe(
			tap((response) => console.log('Creation visibility changed', response)),
		);
	}

	/**
	 * Creates a creation from form data.
	 */
	createCreation (payload: CreationFormPayload): Observable<UserCreationDetail> {
		return this.http.post<UserCreationDetail>(this.endpoint, payload).pipe(
			tap((response) => console.log('Creation created', response)),
		);
	}

	/**
	 * Replaces a creation with form data.
	 */
	updateCreation (params: CreationParams, payload: CreationFormPayload): Observable<UserCreationDetail> {
		return this.http.put<UserCreationDetail>(`${this.endpoint}/${params.id}`, payload).pipe(
			tap((response) => console.log('Creation updated', response)),
		);
	}

	/**
	 * Deletes a creation.
	 */
	deleteCreation (params: CreationParams): Observable<void> {
		return this.http.delete<void>(`${this.endpoint}/${params.id}`).pipe(
			tap((response) => console.log('Creation deleted', response)),
		);
	}

	/**
	 * Likes a creation as the signed-in user. Liking it again changes nothing.
	 */
	likeCreation (params: CreationParams): Observable<void> {
		return this.http.put<void>(`${this.endpoint}/${params.id}/like`, null).pipe(
			tap((response) => console.log('Creation liked', response)),
		);
	}

	/**
	 * Takes back the like of the signed-in user on a creation. Doing it when there is no like
	 * changes nothing.
	 */
	unlikeCreation (params: CreationParams): Observable<void> {
		return this.http.delete<void>(`${this.endpoint}/${params.id}/like`).pipe(
			tap((response) => console.log('Creation like taken back', response)),
		);
	}
}
