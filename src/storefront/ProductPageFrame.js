import { __, sprintf } from '@wordpress/i18n';
import { MoneyProvider, PricePair } from '../components';
import Media from '../components/Media';

/**
 * The product a preview of add-ons sits on: the box's anchor, or the first row.
 *
 * @param {Object} payload Storefront payload.
 * @return {Object|null} Product row.
 */
export function frameProduct( payload ) {
	const rows = payload.products || [];
	const anchor = Number( payload.config?.fbt?.anchor ) || 0;
	return (
		rows.find(
			( row ) => Number( row.product_id ) === anchor && ! row.variation_id
		) ||
		rows[ 0 ] ||
		null
	);
}

/**
 * Editor preview only: a product page drawn around the add-ons block, laid out like
 * WooCommerce's own, so the merchant sees where shoppers meet it. The block sits above
 * or below the add to cart form, as the box's position says. Nothing here is clickable.
 *
 * @param {Object}  props
 * @param {Object}  props.payload  Storefront payload.
 * @param {Element} props.children The add-ons block.
 */
export default function ProductPageFrame( { payload, children } ) {
	const product = frameProduct( payload );
	if ( ! product ) {
		return children;
	}
	const before = payload.config?.fbt?.position === 'before';
	const image = product.image
		? { ...product.image, sizes: '(max-width: 782px) 100vw, 50vw' }
		: undefined;

	return (
		<MoneyProvider settings={ payload.money }>
			<div className="mmbb-pdp">
				<p className="mmbb-pdp__caption">
					{ sprintf(
						/* translators: %s: Product name. */
						__(
							'Shown on the product page of %s, as shoppers see it.',
							'productboxes-mix-and-match-box-builder'
						),
						product.name
					) }
				</p>
				<div className="mmbb-pdp__grid">
					<div className="mmbb-pdp__gallery" aria-hidden="true">
						<Media image={ image } name="" />
					</div>
					<div className="mmbb-pdp__summary">
						{ product.meta ? (
							<span className="mmbb-pdp__meta">
								{ product.meta }
							</span>
						) : null }
						<p className="mmbb-pdp__name">{ product.name }</p>
						<PricePair
							className="mmbb-pdp__price"
							size="lg"
							total={ product.price }
							compareAt={
								product.compare_at > product.price
									? product.compare_at
									: null
							}
						/>
						<div className="mmbb-pdp__desc" aria-hidden="true">
							<span className="mmbb-pdp__line" />
							<span className="mmbb-pdp__line" />
							<span className="mmbb-pdp__line" />
						</div>
						{ before ? children : null }
						<div className="mmbb-pdp__form" aria-hidden="true">
							<span className="mmbb-pdp__qty">1</span>
							<span className="mmbb-pdp__cart">
								{ __(
									'Add to cart',
									'productboxes-mix-and-match-box-builder'
								) }
							</span>
						</div>
						{ before ? null : children }
					</div>
				</div>
			</div>
		</MoneyProvider>
	);
}
