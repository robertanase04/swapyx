import type { Metadata } from "next";
import { currentUser, listings, myHome } from "@/modules/listings";
import { ExploreView } from "./explore-view";

export const metadata: Metadata = { title: "Explore homes · Swapyx" };

export default function ExplorePage() {
  return (
    <ExploreView
      listings={listings}
      myHome={myHome}
      userName={currentUser.name}
    />
  );
}
