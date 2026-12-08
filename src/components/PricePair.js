import { __ } from '@wordpress/i18n';
import { useMoney } from './MoneyContext';
import { cx } from './utils';

/**
 * The price after a discount, next to the old one struck through. Screen readers
 * hear "Was" before the old price and "Now" before the new one.
 *
 * @param {Object}      props
 * @param {number}      props.total     Price to pay, in minor units.
 * @param {number|null} props.compareAt Old price in minor units. Hidden when empty or not above the total.
 * @param {string}      props.size      'md' or 'lg'.
 * @param {string}      props.className Extra class names.
 */
export default function PricePair( {
	total = 0,
	compareAt = null,
	size = 'md',
	className,
} ) {
	const formatMoney = useMoney();
	const showOld = Boolean( compareAt ) && compareAt > total;
	return (
		<span
			className={ cx( 'mmbb-price', 'mmbb-price--' + size, className ) }
		>
			{ showOld ? (
				<s className="mmbb-price__old">
					<span className="mmbb-sr">
						{ __(
							'Was',
							'productboxes-mix-and-match-box-builder'
						) }{ ' ' }
					</span>
					{ formatMoney( compareAt ) }
				</s>
			) : null }
			<b className="mmbb-price__now">
				{ showOld ? (
					<span className="mmbb-sr">
						{ __(
							'Now',
							'productboxes-mix-and-match-box-builder'
						) }{ ' ' }
					</span>
				) : null }
				{ formatMoney( total ) }
			</b>
		</span>
	);
}
