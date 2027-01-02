/** Two cut-outs that throw the shadow of the robber: the body and the arm that reaches for the phone. */

const SIZE = 1024;

function sheet(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.filter = 'blur(3px)';
  ctx.fillStyle = '#fff';
  return [c, ctx];
}

/** Head in profile with a cap and a raised collar. Faces right. */
export function body(): HTMLCanvasElement {
  const [c, ctx] = sheet();
  ctx.fill(
    new Path2D(
      'M150 1100 C140 900 150 742 196 664 C232 604 306 574 376 548 C404 536 414 512 412 482 ' +
        'C384 448 366 400 366 344 C366 250 424 186 512 184 C578 183 628 216 646 272 ' +
        'C694 276 738 292 764 314 C770 322 764 330 754 330 L652 332 C654 348 656 360 662 374 ' +
        'L692 420 C698 430 692 438 682 440 L668 443 C670 452 674 458 672 466 C670 472 664 474 664 480 ' +
        'C664 486 668 490 666 498 C664 516 656 534 634 538 C610 542 590 538 578 544 ' +
        'C574 562 590 578 614 592 C690 628 742 668 766 744 C792 836 796 960 800 1100 Z',
    ),
  );
  return c;
}

/** A bent arm with an open hand. The shoulder sits at the left edge, in the middle. */
export function arm(): HTMLCanvasElement {
  const [c, ctx] = sheet();
  ctx.fill(
    new Path2D(
      'M0 400 C140 396 260 424 372 436 C470 444 560 440 640 446 L652 560 C560 590 470 606 372 620 C250 636 120 640 0 640 Z',
    ),
  );
  ctx.fill(
    new Path2D(
      'M630 456 C690 436 744 436 788 452 C812 462 824 486 820 512 C816 548 786 574 744 578 C700 582 660 566 632 552 Z',
    ),
  );
  ctx.strokeStyle = '#fff';
  ctx.lineCap = ctx.lineJoin = 'round';
  const fingers: [width: number, ...points: number[]][] = [
    [44, 700, 462, 752, 398, 806, 368, 838, 372],
    [45, 776, 472, 850, 430, 912, 424, 950, 444],
    [46, 790, 496, 874, 480, 936, 490, 972, 516],
    [44, 782, 522, 862, 530, 916, 554, 944, 586],
    [38, 756, 548, 822, 580, 862, 614, 878, 648],
  ];
  for (const [width, ...p] of fingers) {
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(p[0]!, p[1]!);
    ctx.bezierCurveTo(p[2]!, p[3]!, p[4]!, p[5]!, p[6]!, p[7]!);
    ctx.stroke();
  }
  return c;
}
