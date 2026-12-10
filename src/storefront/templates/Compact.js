import { __, sprintf } from '@wordpress/i18n';

export default function Compact( { context, children } ) {
	const next = context.tiers.find( ( tier ) => context.count < tier.qty );
	const reached = context.tiers.filter(
		( tier ) => context.count >= tier.qty
	);
	const best = reached[ reached.length - 1 ];
	// Only tiered boxes pass tiers; the others have no deal to badge.
	const deal = best || next;
	const hasHead = context.headline || context.intro || deal;
	return (
		<div className="mmbb-template mmbb-template--compact">
			{ hasHead ? (
				<header className="mmbb-compact__head">
					<div>
						{ context.headline ? (
							<h2>{ context.headline }</h2>
						) : null }
						{ context.intro ? <p>{ context.intro }</p> : null }
					</div>
					{ deal ? (
						<span className="mmbb-compact__deal">
							<b>{ deal.label }</b>
							<small>
								{ best
									? __(
											'now',
											'productboxes-mix-and-match-box-builder'
									  )
									: __(
											'next deal',
											'productboxes-mix-and-match-box-builder'
									  ) }
							</small>
						</span>
					) : null }
				</header>
			) : null }
			{ context.tiers.length ? (
				<ol
					className="mmbb-compact__tiers"
					aria-label={ __(
						'Discount tiers',
						'productboxes-mix-and-match-box-builder'
					) }
				>
					{ context.tiers.map( ( tier ) => (
						<li
							key={ tier.qty }
							className={
								context.count >= tier.qty
									? 'is-current'
									: undefined
							}
						>
							<b>{ tier.label }</b>
							<span>
								{ sprintf(
									/* translators: %d: Number of items. */
									__(
										'%d+ items',
										'productboxes-mix-and-match-box-builder'
									),
									tier.qty
								) }
							</span>
						</li>
					) ) }
				</ol>
			) : null }
			{ children }
		</div>
	);
}
