import { useEffect, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	Button,
	CheckboxControl,
	Notice,
	SearchControl,
} from '@wordpress/components';
import { arrowDown, arrowUp, close } from '@wordpress/icons';
import { useMoney } from '../../components';
import Media from '../../components/Media';
import { getProducts } from '../api';
import { errorMessage, useDebouncedValue, useRequest } from '../hooks';
import { HStack, Item, ItemGroup, Text, VStack } from '../components/wp';
import { useProductCatalog } from './hooks';
import { moveItem } from './state';

const PER_PAGE = 20;
// Products listed at first, and added by each "Show more".
const STEP = 4;

function Thumb( { product } ) {
	return (
		<span className="mmbb-editor__thumb">
			<Media image={ product.image } art="cookie" name="" />
		</span>
	);
}

function pickLabel( on, name ) {
	return on
		? sprintf(
				/* translators: %s: Product name. */
				__( 'Remove %s', 'productboxes-mix-and-match-box-builder' ),
				name
		  )
		: sprintf(
				/* translators: %s: Product name. */
				__( 'Add %s', 'productboxes-mix-and-match-box-builder' ),
				name
		  );
}

/**
 * Pick a list of products by searching the store: the picked ones on top, then
 * the search results with a tick box each. Used for the pages a product page
 * block shows on and for its hand-picked suggestions.
 *
 * @param {Object}   props
 * @param {string}   props.label      Name of the list, for the search field.
 * @param {number[]} props.ids        Picked product ids.
 * @param {Function} props.onChange   Receives the new list of ids.
 * @param {string}   props.error      Message when the list is not valid.
 * @param {boolean}  props.simpleOnly List simple products only.
 * @param {boolean}  props.ordered    Let the picked ones be moved up and down.
 * @param {number}   props.max        Most products that can be picked; 0 for no limit.
 */
export default function ProductIdPicker( {
	label,
	ids,
	onChange,
	error,
	simpleOnly = false,
	ordered = false,
	max = 0,
} ) {
	const formatMoney = useMoney();
	const catalog = useProductCatalog( ids );
	const [ search, setSearch ] = useState( '' );
	const [ page, setPage ] = useState( 1 );
	const [ rows, setRows ] = useState( [] );
	const [ visible, setVisible ] = useState( STEP );
	const query = useDebouncedValue( search.trim(), 300 );
	const request = useRequest(
		() => getProducts( { search: query, page, per_page: PER_PAGE } ),
		[ query, page ]
	);

	useEffect( () => {
		setPage( 1 );
		setRows( [] );
		setVisible( STEP );
	}, [ query ] );

	useEffect( () => {
		if ( ! request.data ) {
			return;
		}
		catalog.remember( request.data );
		setRows( ( current ) => {
			const seen = new Set(
				page === 1 ? [] : current.map( ( p ) => p.id )
			);
			const fresh = request.data.filter( ( p ) => ! seen.has( p.id ) );
			return page === 1 ? fresh : [ ...current, ...fresh ];
		} );
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ request.data ] );

	const full = max > 0 && ids.length >= max;
	const toggle = ( id ) =>
		onChange(
			ids.includes( id )
				? ids.filter( ( x ) => x !== id )
				: [ ...ids, id ]
		);
	const listed = simpleOnly
		? rows.filter( ( product ) => product.type === 'simple' )
		: rows;
	const shown = listed.slice( 0, visible );
	const canLoad = request.data && request.data.length === PER_PAGE;
	const hasMore = listed.length > visible || canLoad;
	const showMore = () => {
		const next = visible + STEP;
		setVisible( next );
		if ( next > listed.length && canLoad && ! request.loading ) {
			setPage( page + 1 );
		}
	};
	const nameOf = ( id ) =>
		catalog.byId[ id ]
			? catalog.byId[ id ].name
			: sprintf(
					/* translators: %d: Product ID. */
					__(
						'Product #%d',
						'productboxes-mix-and-match-box-builder'
					),
					id
			  );

	return (
		<VStack spacing={ 3 } data-mmbb-invalid={ error ? 'true' : undefined }>
			{ ids.length ? (
				<ItemGroup isBordered isSeparated>
					{ ids.map( ( id, index ) => (
						<Item key={ id }>
							<HStack
								spacing={ 2 }
								justify="flex-start"
								alignment="center"
								className="mmbb-editor__row"
							>
								<Thumb product={ catalog.byId[ id ] || {} } />
								<Text
									weight={ 600 }
									className="mmbb-editor__grow"
								>
									{ nameOf( id ) }
								</Text>
								{ ordered ? (
									<>
										<Button
											icon={ arrowUp }
											size="compact"
											disabled={ index === 0 }
											label={ sprintf(
												/* translators: %s: Product name. */
												__(
													'Move %s up',
													'productboxes-mix-and-match-box-builder'
												),
												nameOf( id )
											) }
											onClick={ () =>
												onChange(
													moveItem(
														ids,
														index,
														index - 1
													)
												)
											}
										/>
										<Button
											icon={ arrowDown }
											size="compact"
											disabled={
												index === ids.length - 1
											}
											label={ sprintf(
												/* translators: %s: Product name. */
												__(
													'Move %s down',
													'productboxes-mix-and-match-box-builder'
												),
												nameOf( id )
											) }
											onClick={ () =>
												onChange(
													moveItem(
														ids,
														index,
														index + 1
													)
												)
											}
										/>
									</>
								) : null }
								<Button
									icon={ close }
									size="compact"
									label={ sprintf(
										/* translators: %s: Product name. */
										__(
											'Remove %s',
											'productboxes-mix-and-match-box-builder'
										),
										nameOf( id )
									) }
									onClick={ () => toggle( id ) }
								/>
							</HStack>
						</Item>
					) ) }
				</ItemGroup>
			) : null }
			{ error ? (
				<Notice status="error" isDismissible={ false }>
					{ error }
				</Notice>
			) : null }
			<SearchControl
				label={ label }
				placeholder={ __(
					'Search products by name or SKU',
					'productboxes-mix-and-match-box-builder'
				) }
				value={ search }
				onChange={ setSearch }
				__nextHasNoMarginBottom
			/>
			{ request.error && rows.length === 0 ? (
				<Notice
					status="error"
					isDismissible={ false }
					actions={ [
						{
							label: __(
								'Try again',
								'productboxes-mix-and-match-box-builder'
							),
							onClick: request.reload,
						},
					] }
				>
					{ errorMessage(
						request.error,
						__(
							'The products could not be loaded.',
							'productboxes-mix-and-match-box-builder'
						)
					) }
				</Notice>
			) : (
				<ItemGroup isBordered isSeparated aria-busy={ request.loading }>
					{ shown.map( ( product ) => {
						const on = ids.includes( product.id );
						return (
							<Item key={ product.id }>
								<HStack
									spacing={ 3 }
									justify="flex-start"
									alignment="center"
									className="mmbb-editor__row"
								>
									<CheckboxControl
										label=""
										aria-label={ pickLabel(
											on,
											product.name
										) }
										checked={ on }
										disabled={ full && ! on }
										onChange={ () => toggle( product.id ) }
										__nextHasNoMarginBottom
									/>
									<Thumb product={ product } />
									<VStack
										spacing={ 0 }
										className="mmbb-editor__grow"
									>
										<Text weight={ 600 }>
											{ product.name }
										</Text>
										{ product.sku ? (
											<Text variant="muted">
												{ product.sku }
											</Text>
										) : null }
									</VStack>
									<Text>
										{ product.has_price === false
											? '—'
											: formatMoney( product.price ) }
									</Text>
								</HStack>
							</Item>
						);
					} ) }
					{ ! request.loading && listed.length === 0 ? (
						<Item>
							<Text variant="muted">
								{ __(
									'Nothing matches.',
									'productboxes-mix-and-match-box-builder'
								) }
							</Text>
						</Item>
					) : null }
				</ItemGroup>
			) }
			<HStack spacing={ 3 }>
				<Text variant="muted">
					{ sprintf(
						/* translators: %d: Number of products picked. */
						_n(
							'%d product picked',
							'%d products picked',
							ids.length,
							'productboxes-mix-and-match-box-builder'
						),
						ids.length
					) }
				</Text>
				{ hasMore ? (
					<Button
						variant="secondary"
						isBusy={ request.loading }
						onClick={ showMore }
					>
						{ __(
							'Show more',
							'productboxes-mix-and-match-box-builder'
						) }
					</Button>
				) : null }
			</HStack>
		</VStack>
	);
}
