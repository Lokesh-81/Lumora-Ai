import type {Metadata} from "next"
import {Navbar} from "@/components/navbar"
import {NewsWorkspace} from "@/components/news-workspace"
export const metadata:Metadata={title:"Stock News Intelligence | Lumora AI",description:"Search company headlines, filter by publisher, publication date and topic, and request headline sentiment analysis."}
export default function Page(){return <><Navbar/><NewsWorkspace/></>}
