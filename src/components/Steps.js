import { isValidElement } from '@wordpress/element';
import Icon from './Icon';
import { cx } from './utils';

export default function Steps( {
	steps = [],
	current = 0,
	onStep,
	canStep,
	compact,
} ) {
	return (
		<ol className={ cx( 'mmbb-steps', compact && 'mmbb-steps--compact' ) }>
			{ steps.map( ( s, i ) => {
				const state =
					i < current
						? 'is-done'
						: i === current
						? 'is-current'
						: 'is-next';
				const label =
					s && typeof s === 'object' && ! isValidElement( s )
						? s.label
						: s;
				const href =
					s && typeof s === 'object' && ! isValidElement( s )
						? s.href
						: undefined;
				// A step the shopper can't go to yet is drawn, but not clickable.
				const clickable =
					Boolean( onStep ) && ( ! canStep || canStep( i ) );
				const inner = (
					<>
						<span className="mmbb-step__dot">
							{ i < current ? (
								<Icon
									name="check"
									size={ 14 }
									strokeWidth={ 2.75 }
								/>
							) : (
								i + 1
							) }
						</span>
						<span className="mmbb-step__label">{ label }</span>
					</>
				);
				return (
					<li
						key={ i }
						className={ cx( 'mmbb-step', state ) }
						aria-current={ i === current ? 'step' : undefined }
					>
						{ href ? (
							<a
								className="mmbb-step__btn"
								href={ href }
								onClick={
									clickable
										? ( event ) => {
												// Let the browser handle new-tab clicks.
												if (
													event.defaultPrevented ||
													event.button !== 0 ||
													event.metaKey ||
													event.ctrlKey ||
													event.shiftKey ||
													event.altKey
												) {
													return;
												}
												event.preventDefault();
												onStep( i );
										  }
										: undefined
								}
							>
								{ inner }
							</a>
						) : clickable ? (
							<button
								type="button"
								className="mmbb-step__btn"
								onClick={ () => onStep( i ) }
							>
								{ inner }
							</button>
						) : (
							inner
						) }
						{ i < steps.length - 1 ? (
							<span
								className="mmbb-step__line"
								aria-hidden="true"
							/>
						) : null }
					</li>
				);
			} ) }
		</ol>
	);
}
