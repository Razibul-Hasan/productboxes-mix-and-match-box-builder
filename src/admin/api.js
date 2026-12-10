import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';

const BASE = '/mmbb/v1';

// Drop empty values so the URL only carries real filters.
function clean( params = {} ) {
	const out = {};
	Object.keys( params ).forEach( ( key ) => {
		const value = params[ key ];
		if (
			value !== undefined &&
			value !== null &&
			value !== '' &&
			! ( Array.isArray( value ) && value.length === 0 )
		) {
			out[ key ] = value;
		}
	} );
	return out;
}

export function getCampaigns( params ) {
	return apiFetch( {
		path: addQueryArgs( BASE + '/campaigns', clean( params ) ),
	} );
}

// `type` (tiered / fixed / bundle) starts a blank box from that type's rules.
export function createCampaign( template, title, type ) {
	return apiFetch( {
		path: BASE + '/campaigns',
		method: 'POST',
		data: clean( { template, title, type } ),
	} );
}

export function duplicateCampaign( id ) {
	return apiFetch( {
		path: BASE + '/campaigns/' + id + '/duplicate',
		method: 'POST',
	} );
}

export function bulkCampaigns( action, ids ) {
	return apiFetch( {
		path: BASE + '/campaigns/bulk',
		method: 'POST',
		data: { action, ids },
	} );
}

// Delete every box in the trash for good. Resolves to { deleted }.
export function emptyTrash() {
	return apiFetch( {
		path: BASE + '/campaigns/trash',
		method: 'DELETE',
	} );
}

export function getProducts( params ) {
	return apiFetch( {
		path: addQueryArgs( BASE + '/products', clean( params ) ),
	} );
}

export function getStats( range ) {
	return apiFetch( {
		path: addQueryArgs( BASE + '/stats', { range } ),
	} );
}

export function getSetup() {
	return apiFetch( { path: BASE + '/setup' } );
}

export function markTestDone( done = true ) {
	return apiFetch( {
		path: BASE + '/setup',
		method: 'POST',
		data: { test_done: done },
	} );
}

// Hide (or show) the setup checklist for the current user.
export function dismissChecklist( dismissed = true ) {
	return apiFetch( {
		path: BASE + '/setup',
		method: 'POST',
		data: { dismissed },
	} );
}

export function getCampaign( id ) {
	return apiFetch( { path: BASE + '/campaigns/' + id } );
}

// PUT replaces the config (Save campaign); PATCH merges it (autosave).
export function saveCampaign( id, payload, { autosave = false } = {} ) {
	return apiFetch( {
		path: BASE + '/campaigns/' + id,
		method: autosave ? 'PATCH' : 'PUT',
		data: payload,
	} );
}

// The storefront payload for an unsaved draft. The server sanitizes it and stores nothing.
// `signal` (an AbortSignal) cancels the request when a newer draft replaces it.
export function previewCampaign( id, draft, { signal } = {} ) {
	return apiFetch( {
		path: BASE + '/campaigns/' + id + '/preview',
		method: 'POST',
		data: { title: draft.title, config: draft.config },
		signal,
	} );
}

export function publishCampaign( id, data ) {
	return apiFetch( {
		path: BASE + '/campaigns/' + id + '/publish',
		method: 'POST',
		data,
	} );
}

export function getTerms( params ) {
	return apiFetch( {
		path: addQueryArgs( BASE + '/terms', clean( params ) ),
	} );
}

export function getPages( params ) {
	return apiFetch( {
		path: addQueryArgs( BASE + '/pages', clean( params ) ),
	} );
}

export function getSettings() {
	return apiFetch( { path: BASE + '/settings' } );
}

export function getTheme() {
	return apiFetch( { path: BASE + '/theme' } );
}

export function saveSettings( settings ) {
	return apiFetch( {
		path: BASE + '/settings',
		method: 'POST',
		data: settings,
	} );
}

export function getAnalytics( params ) {
	return apiFetch( {
		path: addQueryArgs( BASE + '/analytics', clean( params ) ),
	} );
}

export async function exportAnalytics( params ) {
	const response = await apiFetch( {
		path: addQueryArgs( BASE + '/analytics/export', clean( params ) ),
		parse: false,
	} );
	const blob = await response.blob();
	const url = window.URL.createObjectURL( blob );
	const link = document.createElement( 'a' );
	link.href = url;
	link.download =
		( response.headers.get( 'Content-Disposition' ) || '' ).match(
			/filename="([^"]+)"/
		)?.[ 1 ] || 'mmbb-analytics.csv';
	link.click();
	window.setTimeout( () => window.URL.revokeObjectURL( url ), 1000 );
}

// Product attributes ("Colour", "Size") with WooCommerce's own REST routes; the plugin's /terms
// route lists categories and tags only.
export function getAttributes() {
	return apiFetch( {
		path: addQueryArgs( '/wc/v3/products/attributes', { per_page: 100 } ),
	} );
}

// The terms of one attribute ("Red", "Blue"). Their ids are what a quiz answer matches on.
export function getAttributeTerms( attributeId, params ) {
	return apiFetch( {
		path: addQueryArgs(
			'/wc/v3/products/attributes/' + attributeId + '/terms',
			clean( { per_page: 100, ...params } )
		),
	} );
}

/**
 * The result of a draft quiz for a set of answers, without saving anything:
 * `{ products, set_size }`. The server answers 400 `mmbb_quiz_answers` until
 * every question has an answer.
 *
 * @param {Object}   config  The draft config.
 * @param {string[]} answers One answer id per question, in order.
 * @return {Promise<{products: Object[], set_size: number}>} The result.
 */
export function previewQuiz( config, answers ) {
	return apiFetch( {
		path: BASE + '/campaigns/quiz-preview',
		method: 'POST',
		data: { config, answers },
	} );
}
