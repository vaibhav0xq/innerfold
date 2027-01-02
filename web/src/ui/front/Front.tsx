import { useApp } from '../../state/app';
import { SiteFooter } from '../site/SiteFooter';
import { SiteHeader } from '../site/SiteHeader';
import { Pictures } from './Pictures';
import {
  Alarm,
  Cases,
  Looks,
  More,
  Product,
  Questions,
  Receipts,
  Setup,
  Statement,
} from './Sections';
import { Robbery } from './Robbery';
import { Wall } from './Wall';
import { End, Night, Story, World } from './World';

export function Front() {
  const { look } = useApp();
  if (look === 'vault') {
    return (
      <World>
        <SiteHeader />
        <main className="site" id="content">
          <Story />
          <Cases />
          <Receipts />
          <Night />
          <Robbery />
          <Statement />
          <Product />
          <Setup />
          <Looks />
          <Questions />
          <End />
        </main>
        <SiteFooter bare />
      </World>
    );
  }
  return (
    <>
      <SiteHeader />
      <main className="site" id="content">
        <Pictures />
        <Cases />
        <Wall />
        <Receipts />
        <Alarm />
        <More />
        <Robbery />
        <Statement />
        <Product />
        <Setup />
        <Looks />
        <Questions />
      </main>
      <SiteFooter />
    </>
  );
}
